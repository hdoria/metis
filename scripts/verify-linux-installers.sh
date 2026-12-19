#!/usr/bin/env bash
set -euo pipefail
shopt -s nullglob

bundle_dir="$(realpath "${1:?Usage: verify-linux-installers.sh BUNDLE_DIR}")"
repo_dir="$(cd "$(dirname "$0")/.." && pwd)"
appimages=("$bundle_dir"/appimage/*.AppImage)
debs=("$bundle_dir"/deb/*.deb)
rpms=("$bundle_dir"/rpm/*.rpm)
if (( ${#appimages[@]} != 1 || ${#debs[@]} != 1 || ${#rpms[@]} != 1 )); then
  echo "Expected one AppImage, one deb and one RPM in $bundle_dir" >&2
  exit 1
fi

scratch="$(mktemp -d)"
trap 'rm -rf "$scratch"' EXIT

validate_contents() {
  local tree="$1"
  local binary desktop legal
  binary="$(find "$tree/usr/bin" -type f -name metis -print -quit)"
  desktop="$(find "$tree/usr/share/applications" -type f -name '*.desktop' -print -quit)"
  legal="$(find "$tree/usr/lib" -path '*/legal/creditos.html' -type f -print -quit)"
  if [[ -z "$binary" || -z "$desktop" || -z "$legal" ]]; then
    echo "Missing the launcher, desktop entry or license notices in $tree" >&2
    return 1
  fi
  local resource_root="${legal%/legal/creditos.html}"
  test -x "$binary"
  file -b "$binary" | grep -F 'ELF'
  desktop-file-validate "$desktop"
  grep -Fx 'Name=Métis' "$desktop"
  grep -E '^Categories=.*Utility(;|$)' "$desktop"
  cmp "$legal" "$repo_dir/site/landing/public/creditos.html"
  cmp "$resource_root/legal/LICENSE.txt" "$repo_dir/LICENSE"
  test -s "$resource_root/mcp-server/index.js"
  test -s "$resource_root/mcp-server/ws-bridge.js"
  test -s "$resource_root/agent-docs/index.md"
}

node "$repo_dir/scripts/appimage-launcher-tools.mjs" validate-appimage-libraries "${appimages[0]}"
(cd "$scratch" && "${appimages[0]}" --appimage-extract >/dev/null)
validate_contents "$scratch/squashfs-root"

deb_name="$(dpkg-deb --field "${debs[0]}" Package)"
if [[ "$deb_name" != metis ]]; then
  echo "Expected Debian package name metis, got $deb_name" >&2
  exit 1
fi
dpkg-deb --extract "${debs[0]}" "$scratch/deb"
validate_contents "$scratch/deb"

rpm_name="$(rpm --query --package --queryformat '%{NAME}' "${rpms[0]}")"
if [[ "$rpm_name" != metis ]]; then
  echo "Expected RPM package name metis, got $rpm_name" >&2
  exit 1
fi
mkdir "$scratch/rpm"
rpm2archive --nocompression - < "${rpms[0]}" |
  tar --warning=no-unknown-keyword -xf - -C "$scratch/rpm"
validate_contents "$scratch/rpm"
