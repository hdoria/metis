use std::fs::File;
use std::io;
use std::path::Path;
use tempfile::NamedTempFile;

#[cfg(any(target_os = "linux", target_os = "macos"))]
fn attributes(file: &File) -> io::Result<std::collections::BTreeMap<std::ffi::OsString, Vec<u8>>> {
    use xattr::FileExt;
    file.list_xattr()?
        .map(|name| {
            let value = file.get_xattr(&name)?.ok_or(io::ErrorKind::NotFound)?;
            Ok((name, value))
        })
        .collect()
}

#[cfg(any(target_os = "linux", target_os = "macos"))]
fn verify_posix(source: &File, staged: &File) -> io::Result<()> {
    use std::os::unix::fs::MetadataExt;
    let before = source.metadata()?;
    let after = staged.metadata()?;
    if (before.mode(), before.uid(), before.gid()) != (after.mode(), after.uid(), after.gid())
        || attributes(source)? != attributes(staged)?
    {
        return Err(io::ErrorKind::PermissionDenied.into());
    }
    Ok(())
}

#[cfg(target_os = "macos")]
pub(super) fn preserve(source: &File, staged: &File) -> io::Result<()> {
    use std::os::fd::AsRawFd;
    let modified = staged.metadata()?.modified()?;
    // Both descriptors remain valid. DATA is excluded so new note bytes survive.
    if unsafe {
        libc::fcopyfile(
            source.as_raw_fd(),
            staged.as_raw_fd(),
            std::ptr::null_mut(),
            libc::COPYFILE_METADATA,
        )
    } != 0
    {
        return Err(io::Error::last_os_error());
    }
    verify_posix(source, staged)?;
    if mac_security(source)? != mac_security(staged)? {
        return Err(io::ErrorKind::PermissionDenied.into());
    }
    staged.set_modified(modified)
}

// fcopyfile can merge inherited ACL entries. Compare the kernel's full extended
// security records before publishing, including on directories with inheritance.
#[cfg(target_os = "macos")]
fn mac_security(file: &File) -> io::Result<Vec<u8>> {
    use std::os::fd::AsRawFd;
    let mut request = libc::attrlist {
        bitmapcount: libc::ATTR_BIT_MAP_COUNT,
        reserved: 0,
        commonattr: libc::ATTR_CMN_EXTENDED_SECURITY,
        volattr: 0,
        dirattr: 0,
        fileattr: 0,
        forkattr: 0,
    };
    // The record starts with its actual number of bytes (FSOPT_REPORT_FULLSIZE).
    let mut buffer = vec![0u8; 4096];
    loop {
        let status = unsafe {
            libc::fgetattrlist(
                file.as_raw_fd(),
                std::ptr::addr_of_mut!(request).cast(),
                buffer.as_mut_ptr().cast(),
                buffer.len(),
                libc::FSOPT_REPORT_FULLSIZE.into(),
            )
        };
        if status != 0 {
            return Err(io::Error::last_os_error());
        }
        let size = u32::from_ne_bytes(buffer[..4].try_into().unwrap()) as usize;
        if size <= buffer.len() {
            buffer.truncate(size);
            return Ok(buffer);
        }
        buffer.resize(size, 0);
    }
}

#[cfg(target_os = "linux")]
pub(super) fn preserve(source: &File, staged: &File) -> io::Result<()> {
    use std::os::unix::fs::{fchown, MetadataExt};
    use xattr::FileExt;
    let metadata = source.metadata()?;
    fchown(staged, Some(metadata.uid()), Some(metadata.gid()))?;
    staged.set_permissions(metadata.permissions())?;
    let expected = attributes(source)?;
    let inherited = attributes(staged)?;
    for name in inherited
        .keys()
        .filter(|name| !expected.contains_key(*name))
    {
        staged.remove_xattr(name)?;
    }
    for (name, value) in expected
        .iter()
        .filter(|(name, value)| inherited.get(*name) != Some(*value))
    {
        staged.set_xattr(name, value)?;
    }
    verify_posix(source, staged)
}

#[cfg(windows)]
pub(super) fn preserve(source: &File, staged: &File) -> io::Result<()> {
    staged.set_permissions(source.metadata()?.permissions())
}

#[cfg(not(any(windows, target_os = "linux", target_os = "macos")))]
pub(super) fn preserve(_source: &File, _staged: &File) -> io::Result<()> {
    Err(io::ErrorKind::Unsupported.into())
}

#[cfg(not(windows))]
pub(super) fn publish(staged: NamedTempFile, target: &Path) -> io::Result<()> {
    staged
        .persist(target)
        .map(|_| ())
        .map_err(|error| error.error)
}

#[cfg(windows)]
pub(super) fn publish(staged: NamedTempFile, target: &Path) -> io::Result<()> {
    use std::os::windows::ffi::OsStrExt;
    use std::ptr::null;
    use windows_sys::Win32::Storage::FileSystem::ReplaceFileW;
    let wide =
        |path: &Path| -> Vec<u16> { path.as_os_str().encode_wide().chain(Some(0)).collect() };
    let target = wide(target);
    let mut temporary = staged.into_temp_path();
    let replacement = wide(&temporary);
    // Zero flags: Windows must merge the original DACL and named streams.
    if unsafe {
        ReplaceFileW(
            target.as_ptr(),
            replacement.as_ptr(),
            null(),
            0,
            null(),
            null(),
        )
    } == 0
    {
        return Err(io::Error::last_os_error());
    }
    temporary.disable_cleanup(true);
    Ok(())
}
