import { afterEach, describe, expect, it } from 'vitest'
import { persistenceScopeFor } from './appSavePersistenceScope'

type RemoteWindow = Window & { METIS_REMOTE_URL?: string; METIS_REMOTE_TOKEN?: string }

afterEach(() => {
  const remote = window as RemoteWindow
  delete remote.METIS_REMOTE_URL
  delete remote.METIS_REMOTE_TOKEN
})

describe('persistenceScopeFor', () => {
  it('scopes saves to the vault folders on a local vault', () => {
    expect(persistenceScopeFor(undefined, '/Users/me/Vault')).toBe('/Users/me/Vault')
    expect(persistenceScopeFor([], '/Users/me/Vault')).toBe('/Users/me/Vault')
    expect(persistenceScopeFor(['/a', '/b'], '/Users/me/Vault')).toEqual(['/a', '/b'])
  })

  it('takes the whole vault on a Métis remote, whose note paths are vault-relative (TOL-422)', () => {
    const remote = window as RemoteWindow
    remote.METIS_REMOTE_URL = 'https://server.test'
    remote.METIS_REMOTE_TOKEN = 'token'
    expect(persistenceScopeFor(['/a'], '/Users/me/Vault')).toBe('')
  })
})
