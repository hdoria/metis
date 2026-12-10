import type { Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { readdirSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { ChangeEmitter } from '../src/changeEmitter.ts'
import { closeVaultServer, createVaultServer } from '../src/server.ts'
import { LocalDiskStore } from '../src/store.ts'
import type { Vault } from '../src/vault.ts'
import { accessTicket, bearer, NOTE, TOKEN } from './accessHelpers.ts'
import { createFixture, type Fixture } from './helpers.ts'

let fixture: Fixture
let vault: Vault
let server: Server
let base: string

const LINK_VIEWER = () => accessTicket('link:l_1', [{ scope: NOTE, role: 'viewer' }])
const LINK_EDITOR = () => accessTicket('link:l_2', [{ scope: NOTE, role: 'editor' }])
const SECRET = 'sk-live-XYZ'

beforeEach(async () => {
  fixture = await createFixture()
  const changes = new ChangeEmitter()
  vault = await fixture.openVault({ fetchIntervalMs: 0, onVaultEvent: (event) => changes.emit(event) })
  server = await createVaultServer({
    vault,
    store: new LocalDiskStore(join(fixture.root, 'server', 'state')),
    token: TOKEN,
    maxBodyBytes: 1 << 20,
    collab: { lingerMs: 10 },
    changes,
  })
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
  for (const path of ['private/salary.md', 'private/plan.md']) {
    const put = await fetch(`${base}/v1/files/${path}`, {
      method: 'PUT',
      headers: { ...bearer(TOKEN), 'if-none-match': '*' },
      body: `# Private\n\nAPI_KEY=${SECRET}\n`,
    })
    expect(put.status).toBe(201)
  }
})

afterEach(async () => {
  await closeVaultServer(server)
  await vault.idle()
  await fixture.cleanup()
})

async function searchAs(ticket: string, query: string, limit: number) {
  const url = `${base}/v1/search?q=${encodeURIComponent(query)}&limit=${limit}`
  return (await (await fetch(url, { headers: bearer(ticket) })).json()) as { results: unknown[]; truncated: boolean }
}

describe('search for a visitor', () => {
  it('does not count notes the visitor cannot read in truncated', async () => {
    expect(await searchAs(LINK_VIEWER(), SECRET, 1)).toEqual({ results: [], truncated: false })
  })

  it('does not tell a link editor whether other notes share a phrase from their note', async () => {
    const ticket = LINK_EDITOR()
    const own = await fetch(`${base}/v1/files/${NOTE}`, { headers: bearer(ticket) })
    const put = await fetch(`${base}/v1/files/${NOTE}`, {
      method: 'PUT',
      headers: { ...bearer(ticket), 'if-match': '*' },
      body: `${await own.text()}\n${SECRET}\n`,
    })
    expect(put.ok).toBe(true)
    const found = await searchAs(ticket, SECRET, 1)
    expect(found.results).toHaveLength(1)
    expect(found.truncated).toBe(false)
  })

  it('still reports truncated for the owner', async () => {
    expect((await searchAs(TOKEN, SECRET, 1)).truncated).toBe(true)
  })
})

describe('GET /v1/entries?since=', () => {
  const entriesSince = (since: string) =>
    fetch(`${base}/v1/entries?since=${encodeURIComponent(since)}`, { headers: bearer(LINK_VIEWER()) })

  it('refuses revision expressions that search commit messages', async () => {
    expect((await entriesSince(':/^Create private/sal')).status).toBe(400)
    expect((await entriesSince(':/^Create private/zzz')).status).toBe(400)
  })

  it('refuses git options', async () => {
    const response = await entriesSince(`--output=${join(fixture.root, 'pwned')}`)
    expect(response.status).toBe(400)
    expect(readdirSync(fixture.root).some((name) => name.startsWith('pwned'))).toBe(false)
  })
})
