import { writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { git } from '../src/git.ts'
import type { VaultChange } from '../src/gitSync.ts'
import type { VaultPath } from '../src/paths.ts'
import type { VaultEvent } from '../src/remoteMirror.ts'
import type { Vault, VaultOptions } from '../src/vault.ts'
import { createFixture, type Fixture, text } from './helpers.ts'

// Saves with a git remote that is slow, hangs or is gone: the save is acknowledged
// once it is committed in the server's clone, and the commit reaches the remote afterwards.

const NOTE = 'welcome.md' as VaultPath
/** Every save must come back well before a remote round trip of this length. */
const REMOTE_DELAY_S = 2
const FAST_SAVE_MS = 1000
const MISSING_REMOTE = '/nonexistent/metis-remote.git'
/** Commits these tests make by hand in the server's clone; CI has no global git identity. */
const TEST_IDENTITY = ['-c', 'user.name=Metis Test', '-c', 'user.email=test@metis.invalid']

let fixture: Fixture
let vault: Vault
let events: VaultEvent[]

/** A vault that pushes in the background, quickly enough for a test. */
async function openVault(options: Partial<VaultOptions> = {}): Promise<Vault> {
  events = []
  vault = await fixture.openVault({
    pushDebounceMs: 50,
    maxPushRetryMs: 200,
    fetchIntervalMs: 0,
    onVaultEvent: (event) => events.push(event),
    ...options,
  })
  return vault
}

/** Makes every fetch and push of the server's clone take `REMOTE_DELAY_S` longer. */
async function slowRemote(): Promise<void> {
  await git(fixture.vaultDir, ['config', 'remote.upstream.uploadpack', `sleep ${REMOTE_DELAY_S}; git-upload-pack`])
  await git(fixture.vaultDir, ['config', 'remote.upstream.receivepack', `sleep ${REMOTE_DELAY_S}; git-receive-pack`])
}

async function setRemoteUrl(url: string): Promise<void> {
  await git(fixture.vaultDir, ['remote', 'set-url', 'upstream', url])
}

/** The note's content on the remote's main branch, or null when it is not there. */
async function onRemote(path: string): Promise<string | null> {
  const result = await git(fixture.remote, ['show', `main:${path}`], { okCodes: [128] })
  return result.code === 0 ? result.stdout : null
}

async function eventually(check: () => Promise<boolean>, timeoutMs = 10_000): Promise<void> {
  const deadline = Date.now() + timeoutMs
  while (!(await check())) {
    if (Date.now() > deadline) throw new Error('condition not met in time')
    await new Promise((resolve) => setTimeout(resolve, 25))
  }
}

async function etagOf(path: VaultPath): Promise<string> {
  return (await vault.read(path)).etag
}

async function timedSave(content: string): Promise<number> {
  const started = performance.now()
  await vault.write(NOTE, text(content), { kind: 'match', etag: await etagOf(NOTE) })
  return performance.now() - started
}

beforeEach(async () => {
  fixture = await createFixture()
})

afterEach(async () => {
  await vault.flushAndPush()
  await vault.idle()
  await fixture.cleanup()
})

describe('saves with a background git remote', () => {
  it('acknowledges a save without contacting a slow remote, then pushes it', async () => {
    await openVault()
    await slowRemote()

    expect(await timedSave('# Welcome\n\nEdited on the web.\n')).toBeLessThan(FAST_SAVE_MS)

    await eventually(async () => events.some((event) => event.type === 'push-success'))
    expect(events.map((event) => event.type)).toEqual(['commit', 'push-success'])
    expect(await onRemote(NOTE)).toBe('# Welcome\n\nEdited on the web.\n')
  })

  it('does not hold a save behind a push that is still talking to the remote', async () => {
    await openVault()
    await timedSave('# Welcome\n\nFirst.\n')
    await slowRemote()
    const pushing = vault.syncNow()
    await new Promise((resolve) => setTimeout(resolve, 200))

    expect(await timedSave('# Welcome\n\nSecond, while the push runs.\n')).toBeLessThan(FAST_SAVE_MS)

    await pushing
    await eventually(async () => (await onRemote(NOTE)) === '# Welcome\n\nSecond, while the push runs.\n')
  })

  it('keeps saving while the remote is unreachable and retries the push until it lands', async () => {
    await openVault()
    await setRemoteUrl(MISSING_REMOTE)

    const result = await vault.write(NOTE, text('# Welcome\n\nOffline edit.\n'), { kind: 'match', etag: await etagOf(NOTE) })
    expect(result).toMatchObject({ outcome: 'updated', pushed: false })
    await eventually(async () => events.some((event) => event.type === 'push-failed'))

    // No further save: the retry alone brings the commit to the remote once it is back.
    await setRemoteUrl(fixture.remote)
    await eventually(async () => (await onRemote(NOTE)) === '# Welcome\n\nOffline edit.\n')
  })

  it('pushes within the longest delay even while saves keep resetting the debounce', async () => {
    await openVault({ pushDebounceMs: 300, maxPushDelayMs: 400 })
    let etag = await etagOf(NOTE)
    let pushedWhileSaving = false
    const until = Date.now() + 1500
    for (let save = 0; Date.now() < until && !pushedWhileSaving; save++) {
      etag = (await vault.write(NOTE, text(`# Welcome\n\nsave ${save}\n`), { kind: 'match', etag })).etag
      pushedWhileSaving = (await onRemote(NOTE))?.includes('save ') ?? false
      await new Promise((resolve) => setTimeout(resolve, 50))
    }
    expect(pushedWhileSaving).toBe(true)
  })

  it('keeps both of two overlapping saves of the same revision', async () => {
    await openVault()
    const base = await etagOf(NOTE)
    const [first, second] = await Promise.all([
      vault.write(NOTE, text('# Welcome\n\nFrom the phone.\n'), { kind: 'match', etag: base }),
      vault.write(NOTE, text('# Welcome\n\nFrom the laptop.\n'), { kind: 'match', etag: base }),
    ])

    expect(first).toMatchObject({ outcome: 'updated', path: NOTE })
    expect(second.outcome).toBe('conflict')
    await eventually(async () => (await onRemote(second.path)) === '# Welcome\n\nFrom the laptop.\n')
    expect(await onRemote(NOTE)).toBe('# Welcome\n\nFrom the phone.\n')
  })

  it('keeps an acknowledged web save at its path and the crossing desktop push as a conflict copy', async () => {
    await openVault()
    await fixture.desktop.commit(NOTE, '# Welcome\n\nFrom the desktop.\n')

    const result = await vault.write(NOTE, text('# Welcome\n\nFrom the web.\n'), { kind: 'match', etag: await etagOf(NOTE) })
    expect(result).toMatchObject({ outcome: 'updated', path: NOTE, pushed: false })

    await eventually(async () => events.some((event) => event.type === 'push-success'))
    const files = (await git(fixture.remote, ['ls-tree', '-r', '--name-only', 'main'])).stdout.split('\n')
    const copies = files.filter((path) => path.startsWith('welcome') && path !== NOTE)
    expect(await onRemote(NOTE)).toBe('# Welcome\n\nFrom the web.\n')
    expect(copies).toHaveLength(1)
    expect(await onRemote(copies[0])).toBe('# Welcome\n\nFrom the desktop.\n')
  })

  it('credits a conflict copy of the desktop text to nobody on the web', async () => {
    await openVault()
    await fixture.desktop.commit(NOTE, '# Welcome\n\nFrom the desktop.\n')
    const ana = { name: 'Ana Souza', email: 'ana@example.com' }
    await vault.write(NOTE, text('# Welcome\n\nFrom the web.\n'), { kind: 'match', etag: await etagOf(NOTE) }, [ana])
    await eventually(async () => events.some((event) => event.type === 'push-success'))

    const files = (await git(fixture.remote, ['ls-tree', '-r', '--name-only', 'main'])).stdout.split('\n')
    const copy = files.find((path) => path.startsWith('welcome') && path !== NOTE) ?? ''
    const copyCommit = await git(fixture.remote, ['log', '-1', '--format=%B', 'main', '--', copy])
    const noteCommit = await git(fixture.remote, ['log', '-1', '--format=%B', 'main', '--', NOTE])
    expect(copyCommit.stdout).not.toContain('ana@example.com')
    expect(noteCommit.stdout).toContain('Co-authored-by: Ana Souza <ana@example.com>')
  })

  it('reports a kept save that a desktop file pushed it to a new path', async () => {
    const nested = 'clients/aurora.md' as VaultPath
    await openVault()
    const changes: VaultChange[] = []
    vault.onChange(async (batch) => {
      changes.push(...batch)
    })
    await fixture.desktop.commit('clients', 'a file where the web needs a folder\n')
    await vault.write(nested, text('# Aurora\n'), { kind: 'absent' })
    await vault.syncNow()

    const moved = changes.find((change) => change.kind === 'rename' && change.from === nested)
    expect(moved).toBeDefined()
    expect(await onRemote(moved?.kind === 'rename' ? moved.to : '')).toBe('# Aurora\n')
  })

  it('restores unpushed saves that a crash left only in the replay backup', async () => {
    await openVault({ pushDebounceMs: 60_000 })
    await setRemoteUrl(MISSING_REMOTE)
    await vault.write(NOTE, text('# Welcome\n\nBefore the crash.\n'), { kind: 'match', etag: await etagOf(NOTE) })
    await vault.flushAndPush()
    // The crash state: the backup names the saves, the branch was already reset to upstream.
    const saved = (await git(fixture.vaultDir, ['rev-parse', 'HEAD'])).stdout.trim()
    await git(fixture.vaultDir, ['update-ref', 'refs/metis/replay-backup', saved])
    await git(fixture.vaultDir, ['reset', '-q', '--hard', 'HEAD~1'])
    await setRemoteUrl(fixture.remote)

    await openVault()
    await eventually(async () => (await onRemote(NOTE)) === '# Welcome\n\nBefore the crash.\n')
    const backup = await git(fixture.vaultDir, ['rev-parse', '-q', '--verify', 'refs/metis/replay-backup'], { okCodes: [1] })
    expect(backup.code).toBe(1)
  })

  it('restores unpushed saves when a crash came right after the conflict-copy commit', async () => {
    await openVault({ pushDebounceMs: 60_000 })
    await setRemoteUrl(MISSING_REMOTE)
    await vault.write(NOTE, text('# Welcome\n\nBefore the copy commit.\n'), { kind: 'match', etag: await etagOf(NOTE) })
    await vault.flushAndPush()
    const saved = (await git(fixture.vaultDir, ['rev-parse', 'HEAD'])).stdout.trim()
    await git(fixture.vaultDir, ['update-ref', 'refs/metis/replay-backup', saved])
    await git(fixture.vaultDir, ['reset', '-q', '--hard', 'HEAD~1'])
    await writeFile(join(fixture.vaultDir, 'welcome (conflict).md'), 'remote text\n')
    await git(fixture.vaultDir, ['add', '-A'])
    await git(fixture.vaultDir, [...TEST_IDENTITY, 'commit', '-q', '-m', 'Keep the remote version of 1 file(s) as conflict copies'])
    await setRemoteUrl(fixture.remote)

    await openVault()
    await eventually(async () => (await onRemote(NOTE)) === '# Welcome\n\nBefore the copy commit.\n')
    expect(await onRemote('welcome (conflict).md')).toBeNull()
  })

  it('never rewinds newer saves to a backup left behind by a finished replay', async () => {
    const before = (await git(fixture.remote, ['rev-parse', 'main'])).stdout.trim()
    await openVault()
    await fixture.desktop.commit(NOTE, '# Welcome\n\nFrom the desktop.\n')
    await vault.write(NOTE, text('# Welcome\n\nFrom the web.\n'), { kind: 'match', etag: await etagOf(NOTE) })
    await eventually(async () => (await onRemote(NOTE)) === '# Welcome\n\nFrom the web.\n')
    await vault.write('later.md' as VaultPath, text('# Later\n'), { kind: 'absent' })
    await eventually(async () => (await onRemote('later.md')) === '# Later\n')
    await vault.flushAndPush()
    // A stale backup: the pre-replay web commit, off the history the branch now has.
    const tree = (await git(fixture.vaultDir, ['rev-parse', `${before}^{tree}`])).stdout.trim()
    const stale = (await git(fixture.vaultDir, [...TEST_IDENTITY, 'commit-tree', tree, '-p', before, '-m', 'web'])).stdout.trim()
    await git(fixture.vaultDir, ['update-ref', 'refs/metis/replay-backup', stale])

    await openVault()
    expect(await vault.read('later.md' as VaultPath)).not.toBeNull()
    const backup = await git(fixture.vaultDir, ['rev-parse', '-q', '--verify', 'refs/metis/replay-backup'], { okCodes: [1] })
    expect(backup.code).toBe(1)
  })

  it('reports the conflict copy of a kept save once, not again with later desktop pushes', async () => {
    await openVault()
    const changes: VaultChange[] = []
    vault.onChange(async (batch) => {
      changes.push(...batch)
    })
    await fixture.desktop.commit(NOTE, '# Welcome\n\nFrom the desktop.\n')
    await vault.write(NOTE, text('# Welcome\n\nFrom the web.\n'), { kind: 'match', etag: await etagOf(NOTE) })
    await vault.syncNow()
    expect(changes.filter((change) => change.kind === 'upsert' && change.conflictCopy)).toHaveLength(1)

    changes.length = 0
    await fixture.desktop.commit(NOTE, null)
    expect(await vault.syncNow()).toMatchObject({ pulled: true, pushed: true })

    expect(changes).toEqual([{ kind: 'delete', path: NOTE }])
  })

  it('syncs desktop pushes in through the background queue and reports the pull', async () => {
    await openVault()
    await fixture.desktop.commit('desktop.md', '# Desktop\n')

    expect(await vault.syncNow()).toMatchObject({ pulled: true, pushed: true })
    expect((await vault.read('desktop.md' as VaultPath)).bytes.toString()).toBe('# Desktop\n')
    expect(events.map((event) => event.type)).toEqual(['pull', 'push-success'])
  })

  it('pulls desktop pushes on its own when background fetch is on', async () => {
    await openVault({ fetchIntervalMs: 50 })
    await fixture.desktop.commit('fetched.md', '# Fetched\n')

    await eventually(async () => events.some((event) => event.type === 'pull'))
    expect((await vault.read('fetched.md' as VaultPath)).bytes.toString()).toBe('# Fetched\n')
  })

  it('logs what an unreachable remote answered on one line, with its control characters escaped', async () => {
    const lines: string[] = []
    await openVault({ log: (line) => lines.push(line) })
    await setRemoteUrl(`${MISSING_REMOTE}\u001b[31m`)

    expect(await vault.syncNow()).toMatchObject({ pulled: false })

    const failure = lines.find((line) => line.startsWith('fetch failed')) ?? ''
    expect(failure).toContain('nonexistent')
    const controls = [...failure].filter((char) => char.charCodeAt(0) < 0x20 || char.charCodeAt(0) === 0x7f)
    expect(controls).toEqual([])
    await setRemoteUrl(fixture.remote)
  })

  it('pushes commits left local by a previous run without waiting for a new save', async () => {
    await openVault({ pushDebounceMs: 60_000 })
    await setRemoteUrl(MISSING_REMOTE)
    await vault.write(NOTE, text('# Welcome\n\nBefore the restart.\n'), { kind: 'match', etag: await etagOf(NOTE) })
    await vault.flushAndPush()
    await setRemoteUrl(fixture.remote)

    await openVault()
    await eventually(async () => (await onRemote(NOTE)) === '# Welcome\n\nBefore the restart.\n')
  })

  it('retries a failed sync push in the background', async () => {
    await openVault({ pushDebounceMs: 60_000 })
    await vault.write(NOTE, text('# Welcome\n\nSynced later.\n'), { kind: 'match', etag: await etagOf(NOTE) })
    await setRemoteUrl(MISSING_REMOTE)
    expect((await vault.syncNow()).pushed).toBe(false)
    await setRemoteUrl(fixture.remote)

    await eventually(async () => (await onRemote(NOTE)) === '# Welcome\n\nSynced later.\n')
  })

  it('leaves commits local and says so when the remote is gone at shutdown', async () => {
    const lines: string[] = []
    await openVault({ log: (line) => lines.push(line), pushDebounceMs: 60_000 })
    await vault.write(NOTE, text('# Welcome\n\nLast edit.\n'), { kind: 'match', etag: await etagOf(NOTE) })
    await setRemoteUrl(MISSING_REMOTE)

    await vault.flushAndPush()

    expect(lines).toContain('WARNING: failed to push 1 commit(s) on shutdown; they remain local only')
    await setRemoteUrl(fixture.remote)
  })
})
