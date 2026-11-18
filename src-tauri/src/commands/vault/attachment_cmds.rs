use crate::vault::{self, AttachmentRenameRequest, AttachmentRenameResult};

use super::VaultBoundary;

#[tauri::command]
pub fn rename_attachment(
    vault_path: String,
    source_path: String,
    requested_name: String,
) -> Result<AttachmentRenameResult, String> {
    let boundary = VaultBoundary::from_request(Some(&vault_path))?;
    crate::vault::guarded_write::with_worktree_mutation(&[boundary.requested_root()], || {
        let validated = boundary.validate_existing_paths(&[source_path])?;
        crate::vault::write_scope::WriteScope::new(boundary.requested_root())?
            .validate(std::path::Path::new(&validated[0]))?;
        vault::rename_attachment(AttachmentRenameRequest {
            requested_name: &requested_name,
            source_path: &validated[0],
            vault_path: boundary.requested_root().to_string_lossy().as_ref(),
        })
    })
}
