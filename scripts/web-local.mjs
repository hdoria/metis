#!/usr/bin/env node
// pnpm web:local [--vault <git repo>] [--skip-build]
//
// Runs the web build against a local Métis server in one command, for manual testing.
// With --vault pointing at a working git repository (for example ~/projects/hugo-os), the server
// serves a bare snapshot of it: edits made in the browser are committed to the snapshot only, never
// to the repository or its remote. Without --vault it serves a seeded throwaway vault.
// Everything lives under <tmpdir>/metis-web-local/<name>/ and is reused on the next run.

import { spawn, spawnSync } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { chmodSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { basename, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const REPO_ROOT = fileURLToPath(new URL('..', import.meta.url))
const WEB_DIST = join(REPO_ROOT, 'apps/web/dist')
const SERVER_PORT = 8787
const SERVER_URL = `http://127.0.0.1:${SERVER_PORT}`

export function parseArgs(argv) {
  const options = { vault: null, skipBuild: false }
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index]
    if (arg === '--skip-build') options.skipBuild = true
    else if (arg === '--vault') options.vault = argv[++index] ?? ''
    else if (arg !== '--') throw new Error(`Unknown argument: ${arg}`)
  }
  if (options.vault === '') throw new Error('--vault needs a path')
  return options
}

export function workspaceName(vaultPath) {
  if (!vaultPath) return 'throwaway'
  return basename(resolve(vaultPath)).replace(/\.git$/, '').replace(/[^A-Za-z0-9._-]/g, '-') || 'vault'
}

/**
 * The web caches vault entries per origin, so two vaults on one port would show each other's
 * notes. The throwaway vault keeps the default 4173; a named vault gets a stable port of its own.
 */
export function previewPort(name) {
  if (name === 'throwaway') return 4173
  let hash = 0
  for (const char of name) hash = (hash * 31 + char.charCodeAt(0)) % 1000
  return 4174 + (hash % 100)
}

/** The shell reads its remote from these two globals; see src/lib/vaultBackend/remoteConfig.ts. */
export function injectRemoteConfig(html, token) {
  const script = `<script>window.METIS_REMOTE_URL=location.origin;window.METIS_REMOTE_TOKEN=${JSON.stringify(token)};</script>`
  if (!html.includes('<head>')) throw new Error('index.html has no <head>')
  return html.replace('<head>', `<head>${script}`)
}

function run(command, args, options = {}) {
  const result = spawnSync(command, args, { stdio: 'inherit', cwd: REPO_ROOT, ...options })
  if (result.status !== 0) throw new Error(`${command} ${args.join(' ')} failed`)
}

function prepareRemote(vault, workDir) {
  const remote = join(workDir, 'vault.git')
  if (existsSync(remote)) return remote
  if (!vault) {
    run('pnpm', ['server:seed', remote])
    return remote
  }
  const source = resolve(vault)
  if (!existsSync(join(source, '.git'))) throw new Error(`${source} is not a git working copy`)
  console.log(`Snapshot of ${source} (committed state only) -> ${remote}`)
  run('git', ['clone', '--bare', '--quiet', source, remote])
  return remote
}

// One token per workspace, so a page the service worker cached keeps working on the next run.
function workspaceToken(workDir) {
  const file = join(workDir, 'token')
  if (!existsSync(file)) {
    writeFileSync(file, randomBytes(24).toString('hex'), { mode: 0o600 })
    chmodSync(file, 0o600)
  }
  return readFileSync(file, 'utf8').trim()
}

async function waitForServer(server) {
  for (let attempt = 0; attempt < 240; attempt += 1) {
    if (server.exitCode !== null) throw new Error('The server exited during startup')
    try {
      if ((await fetch(`${SERVER_URL}/healthz`)).ok) return
    } catch {
      // not listening yet
    }
    await new Promise((done) => setTimeout(done, 500))
  }
  throw new Error('The server did not answer /healthz within two minutes')
}

function startServer(remote, workDir, token) {
  return spawn('pnpm', ['run', 'server'], {
    cwd: REPO_ROOT,
    stdio: 'inherit',
    env: {
      ...process.env,
      METIS_SERVER_TOKEN: token,
      METIS_VAULT_REMOTE_URL: remote,
      METIS_SERVER_DATA_DIR: join(workDir, 'data'),
      METIS_SERVER_PORT: String(SERVER_PORT),
    },
  })
}

function remoteConfigPlugin(token) {
  return {
    name: 'metis-web-local-remote-config',
    configurePreviewServer(server) {
      server.middlewares.use((req, res, next) => {
        const path = (req.url ?? '/').split('?')[0]
        if (path !== '/' && path !== '/index.html') return next()
        const html = injectRemoteConfig(readFileSync(join(WEB_DIST, 'index.html'), 'utf8'), token)
        res.setHeader('Content-Type', 'text/html; charset=utf-8')
        res.setHeader('Cache-Control', 'no-store')
        res.end(html)
      })
    },
  }
}

async function startPreview(token, port) {
  process.env.METIS_REMOTE_URL = SERVER_URL
  process.env.METIS_WEB_PORT = String(port)
  const { preview } = await import('vite')
  return preview({ configFile: join(REPO_ROOT, 'apps/web/vite.config.ts'), plugins: [remoteConfigPlugin(token)] })
}

async function main() {
  const options = parseArgs(process.argv.slice(2))
  const name = workspaceName(options.vault)
  const workDir = join(tmpdir(), 'metis-web-local', name)
  mkdirSync(workDir, { recursive: true })
  const remote = prepareRemote(options.vault, workDir)
  const token = workspaceToken(workDir)
  if (!options.skipBuild || !existsSync(join(WEB_DIST, 'index.html'))) run('pnpm', ['build:web'])

  const server = startServer(remote, workDir, token)
  const stop = () => {
    server.kill('SIGTERM')
    process.exit(0)
  }
  process.on('SIGINT', stop)
  process.on('SIGTERM', stop)
  await waitForServer(server)
  const port = previewPort(name)
  const previewServer = await startPreview(token, port)
  console.log(`\nMétis web: ${previewServer.resolvedUrls?.local?.[0] ?? `http://127.0.0.1:${port}/`}`)
  console.log(`Vault snapshot: ${remote}\nWork dir: ${workDir}\nCtrl+C stops both servers.`)
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((error) => {
    console.error(error.message)
    process.exit(1)
  })
}
