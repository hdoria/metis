import { Buffer } from 'node:buffer'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import process from 'node:process'

const repoRoot = resolve(import.meta.dirname, '..')
const icons = join(repoRoot, 'src-tauri', 'icons')
const tauriCli = createRequire(import.meta.url).resolve('@tauri-apps/cli/tauri.js')
const targets = [
  { source: 'icon-source.png', rendered: 'icon.icns', destination: 'icon.icns', args: [] },
  { source: '512x512.png', rendered: '512x512.png', destination: 'macos-512x512.png', args: ['--png', '512'] },
  { source: '512x512-dark.png', rendered: '512x512.png', destination: 'macos-512x512-dark.png', args: ['--png', '512'] },
]

function frameArtwork(source) {
  const artwork = readFileSync(join(icons, source)).toString('base64')
  return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="1024" height="1024" viewBox="0 0 1024 1024">
  <defs>
    <clipPath id="tile"><rect x="100" y="100" width="824" height="824" rx="185" /></clipPath>
  </defs>
  <image clip-path="url(#tile)" x="100" y="100" width="824" height="824" xlink:href="data:image/png;base64,${artwork}" />
</svg>
`
}

function orderIcnsEntries(bytes) {
  if (bytes.toString('ascii', 0, 4) !== 'icns' || bytes.readUInt32BE(4) !== bytes.length) {
    throw new Error('Invalid ICNS header')
  }

  const entries = []
  for (let offset = 8; offset < bytes.length;) {
    const length = bytes.readUInt32BE(offset + 4)
    const end = offset + length
    if (length < 8 || end > bytes.length) {
      throw new Error('Invalid ICNS entry length')
    }
    entries.push(bytes.subarray(offset, end))
    offset = end
  }

  // Tauri emits ICNS entries in Rust HashMap order. Sort by type and keep each payload intact.
  entries.sort((left, right) => left.readUInt32BE(0) - right.readUInt32BE(0))
  return Buffer.concat([bytes.subarray(0, 8), ...entries])
}

function renderIcon(workspace, { source, rendered, destination, args }) {
  const svg = join(workspace, `${destination}.svg`)
  const output = join(workspace, destination)
  writeFileSync(svg, frameArtwork(source))
  execFileSync(process.execPath, [tauriCli, 'icon', svg, '--output', output, ...args], {
    cwd: repoRoot,
    stdio: 'inherit',
  })
  const bytes = readFileSync(join(output, rendered))
  return { destination, bytes: rendered === 'icon.icns' ? orderIcnsEntries(bytes) : bytes }
}

const workspace = mkdtempSync(join(tmpdir(), 'metis-macos-icons-'))
try {
  // The default Tauri render also emits other platform icons into the temporary directory.
  const outputs = targets.map((target) => renderIcon(workspace, target))
  for (const { destination, bytes } of outputs) {
    writeFileSync(join(icons, destination), bytes)
  }
} finally {
  rmSync(workspace, { recursive: true, force: true })
}
