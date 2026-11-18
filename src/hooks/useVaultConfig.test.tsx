import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { APP_STORAGE_KEYS } from '../constants/appStorage'
import { loadDisplayModeOverrides, saveDisplayModeOverride } from '../utils/propertyTypes'
import {
  readOwnerDisplayModeOverrides,
  subscribeOwnerDisplayModeChanges,
  updateOwnerDisplayModeOverride,
  useVaultConfig,
} from './useVaultConfig'

const ownerA = '/disposable/a'
const ownerB = '/disposable/b/'
const keyA = `metis:vault-config:${ownerA}`
const keyB = `metis:vault-config:${ownerB}`

function storageEvent(key: string | null, newValue: string | null, storageArea: Storage = localStorage) {
  window.dispatchEvent(new StorageEvent('storage', { key, newValue, storageArea }))
}

describe('owner property display policy', () => {
  beforeEach(() => {
    localStorage.clear()
    localStorage.setItem(APP_STORAGE_KEYS.configMigrationFlag, '1')
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('publishes exact owners after persisting each set or removal', () => {
    const active = JSON.stringify({ property_display_modes: { Status: 'text' }, zoom: 1.2 })
    localStorage.setItem(keyA, active)
    localStorage.setItem(keyB, JSON.stringify({ future: { version: 2 }, editor_mode: 'raw' }))
    renderHook(() => useVaultConfig(ownerA))
    const notices: unknown[] = []
    const unsubscribe = subscribeOwnerDisplayModeChanges((root) => {
      notices.push([root, readOwnerDisplayModeOverrides(ownerB)])
    })
    try {
      expect(updateOwnerDisplayModeOverride(ownerB, { property: 'Status', mode: 'status' })).toBe(true)
      expect(updateOwnerDisplayModeOverride(ownerB, { property: 'Status', mode: null })).toBe(true)
      expect(notices).toEqual([[ownerB, { Status: 'status' }], [ownerB, {}]])
      expect(localStorage.getItem(keyA)).toBe(active)
      expect(JSON.parse(localStorage.getItem(keyB)!)).toEqual({
        future: { version: 2 }, editor_mode: 'raw', property_display_modes: null,
      })
      expect(localStorage.getItem('metis:vault-config:/disposable/b')).toBeNull()
      expect(loadDisplayModeOverrides()).toEqual({ Status: 'text' })
    } finally {
      unsubscribe()
    }
  })

  it('updates the active config and cache on an owner write without a second persistence call', () => {
    const { result } = renderHook(() => useVaultConfig(ownerA))
    const save = vi.spyOn(Storage.prototype, 'setItem')
    act(() => { updateOwnerDisplayModeOverride(ownerA, { property: 'Status', mode: 'text' }) })
    expect(save).toHaveBeenCalledTimes(1)
    expect(result.current.config.property_display_modes).toEqual({ Status: 'text' })
    expect(loadDisplayModeOverrides()).toEqual({ Status: 'text' })
  })

  it('merges a legacy active-vault selection into newer storage before a remote event arrives', () => {
    renderHook(() => useVaultConfig(ownerA))
    localStorage.setItem(keyA, '{"property_display_modes":{"Other":"number"},"future":{"version":2}}')

    act(() => { saveDisplayModeOverride('Status', 'text') })

    expect(readOwnerDisplayModeOverrides(ownerA)).toEqual({ Other: 'number', Status: 'text' })
    expect(loadDisplayModeOverrides()).toEqual({ Other: 'number', Status: 'text' })
    expect(JSON.parse(localStorage.getItem(keyA)!).future).toEqual({ version: 2 })
  })

  it('notifies mounted owner readers when the existing active-vault migration writes a policy', () => {
    localStorage.removeItem(APP_STORAGE_KEYS.configMigrationFlag)
    localStorage.setItem(APP_STORAGE_KEYS.propertyModes, '{"Status":"text"}')
    const notices: unknown[] = []
    const unsubscribe = subscribeOwnerDisplayModeChanges((root) => {
      notices.push([root, readOwnerDisplayModeOverrides(ownerA)])
    })
    try {
      renderHook(() => useVaultConfig(ownerA))
      expect(notices).toEqual([[ownerA, { Status: 'text' }]])
    } finally {
      unsubscribe()
    }
  })

  it('skips an invalid legacy policy while preserving owner fields and migrating other preferences', () => {
    localStorage.removeItem(APP_STORAGE_KEYS.configMigrationFlag)
    localStorage.setItem(APP_STORAGE_KEYS.propertyModes, '{"Status":"text","Future":"future"}')
    localStorage.setItem(APP_STORAGE_KEYS.zoom, '120')
    localStorage.setItem(keyA, '{"future":{"version":2},"editor_mode":"raw"}')
    const notify = vi.fn()
    const unsubscribe = subscribeOwnerDisplayModeChanges(notify)
    try {
      const { result } = renderHook(() => useVaultConfig(ownerA))
      expect(readOwnerDisplayModeOverrides(ownerA)).toEqual({})
      expect(result.current.config.property_display_modes).toBeNull()
      expect(loadDisplayModeOverrides()).toEqual({})
      expect(result.current.config.zoom).toBe(1.2)
      expect(JSON.parse(localStorage.getItem(keyA)!)).toMatchObject({
        future: { version: 2 }, editor_mode: 'raw', zoom: 1.2, property_display_modes: null,
      })
      expect(notify).not.toHaveBeenCalled()
      act(() => { updateOwnerDisplayModeOverride(ownerA, { property: 'Status', mode: 'status' }) })
      expect(readOwnerDisplayModeOverrides(ownerA)).toEqual({ Status: 'status' })
      expect(notify).toHaveBeenCalledExactlyOnceWith(ownerA)
    } finally {
      unsubscribe()
    }
  })

  it('binds the persisted settings after a failed migration write and retries on remount', () => {
    const markerKey = APP_STORAGE_KEYS.configMigrationFlag
    localStorage.removeItem(markerKey)
    localStorage.setItem(APP_STORAGE_KEYS.propertyModes, '{"Status":"text"}')
    const initial = '{"future":{"version":2},"editor_mode":"raw","property_display_modes":null}'
    localStorage.setItem(keyA, initial)

    const write = Storage.prototype.setItem
    const markerAtOwnerWrite: (string | null)[] = []
    let failOwnerWrite = true
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function (this: Storage, key, value) {
      if (key === keyA) {
        markerAtOwnerWrite.push(this.getItem(markerKey))
        if (failOwnerWrite) throw new Error('fixed quota for this owner')
      }
      write.call(this, key, value)
    })
    vi.spyOn(console, 'warn').mockImplementation(() => {})

    const notices: unknown[] = []
    const unsubscribe = subscribeOwnerDisplayModeChanges((root) => {
      notices.push([root, readOwnerDisplayModeOverrides(ownerA), localStorage.getItem(markerKey)])
    })
    try {
      const first = renderHook(() => useVaultConfig(ownerA))
      expect(localStorage.getItem(keyA)).toBe(initial)
      expect(readOwnerDisplayModeOverrides(ownerA)).toEqual({})
      expect(first.result.current.config.property_display_modes).toBeNull()
      expect(first.result.current.config.editor_mode).toBe('raw')
      expect(loadDisplayModeOverrides()).toEqual({})
      expect(localStorage.getItem(markerKey)).toBeNull()
      expect(notices).toEqual([])
      first.unmount()

      failOwnerWrite = false
      const second = renderHook(() => useVaultConfig(ownerA))
      expect(second.result.current.config.property_display_modes).toEqual({ Status: 'text' })
      expect(loadDisplayModeOverrides()).toEqual({ Status: 'text' })
      expect(readOwnerDisplayModeOverrides(ownerA)).toEqual({ Status: 'text' })
      expect(JSON.parse(localStorage.getItem(keyA)!)).toMatchObject({ future: { version: 2 }, editor_mode: 'raw' })
      expect(markerAtOwnerWrite).toEqual([null, null])
      expect(localStorage.getItem(markerKey)).toBe('1')
      expect(notices).toEqual([[ownerA, { Status: 'text' }, '1']])
    } finally {
      unsubscribe()
    }
  })

  it('exposes and publishes the persisted policy when only the completion marker write fails', () => {
    const markerKey = APP_STORAGE_KEYS.configMigrationFlag
    localStorage.removeItem(markerKey)
    localStorage.setItem(APP_STORAGE_KEYS.propertyModes, '{"Status":"text"}')
    const write = Storage.prototype.setItem
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function (this: Storage, key, value) {
      if (key === markerKey) throw new Error('completion marker unavailable')
      write.call(this, key, value)
    })
    const notices: unknown[] = []
    const unsubscribe = subscribeOwnerDisplayModeChanges((root) => {
      notices.push([root, readOwnerDisplayModeOverrides(ownerA)])
    })
    try {
      const { result } = renderHook(() => useVaultConfig(ownerA))
      expect(localStorage.getItem(markerKey)).toBeNull()
      expect(readOwnerDisplayModeOverrides(ownerA)).toEqual({ Status: 'text' })
      expect(result.current.config.property_display_modes).toEqual({ Status: 'text' })
      expect(loadDisplayModeOverrides()).toEqual({ Status: 'text' })
      expect(notices).toEqual([[ownerA, { Status: 'text' }]])
    } finally {
      unsubscribe()
    }
  })

  it('publishes neither unreadable nor unwritable policy as saved', () => {
    const notify = vi.fn()
    const unsubscribe = subscribeOwnerDisplayModeChanges(notify)
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    try {
      vi.spyOn(Storage.prototype, 'getItem').mockImplementationOnce(() => { throw new Error('access denied') })
      expect(updateOwnerDisplayModeOverride(ownerB, { property: 'Status', mode: 'status' })).toBe(false)
      vi.spyOn(Storage.prototype, 'setItem').mockImplementationOnce(() => { throw new Error('quota') })
      expect(updateOwnerDisplayModeOverride(ownerB, { property: 'Status', mode: 'status' })).toBe(false)
      expect(localStorage.getItem(keyB)).toBeNull()
      expect(notify).not.toHaveBeenCalled()
    } finally {
      unsubscribe()
    }
  })

  it.each([
    'invalid JSON',
    '[]',
    '{"property_display_modes":["text"]}',
    '{"property_display_modes":{"Status":"text","Future":"future_mode"}}',
  ])('refuses to change malformed owner policy %s', (raw) => {
    localStorage.setItem(keyB, raw)
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    expect(() => readOwnerDisplayModeOverrides(ownerB)).toThrow('unavailable')
    expect(updateOwnerDisplayModeOverride(ownerB, { property: 'Status', mode: null })).toBe(false)
    expect(localStorage.getItem(keyB)).toBe(raw)
  })

  it('retains all eight display modes when editing the owner policy', () => {
    const modes = {
      A: 'text', B: 'number', C: 'date', D: 'boolean', E: 'status', F: 'url', G: 'tags', H: 'color',
    }
    localStorage.setItem(keyB, JSON.stringify({ property_display_modes: modes }))
    expect(updateOwnerDisplayModeOverride(ownerB, { property: 'Extra', mode: 'number' })).toBe(true)
    expect(readOwnerDisplayModeOverrides(ownerB)).toEqual({ ...modes, Extra: 'number' })
    expect(updateOwnerDisplayModeOverride(ownerB, { property: 'Extra', mode: 'future' as never })).toBe(false)
    expect(readOwnerDisplayModeOverrides(ownerB)).toEqual({ ...modes, Extra: 'number' })
  })

  it('forwards localStorage changes, invalidation and removal without echoing writes', () => {
    const { result } = renderHook(() => useVaultConfig(ownerA))
    const notices: unknown[] = []
    const unsubscribe = subscribeOwnerDisplayModeChanges((root) => {
      notices.push([
        root,
        readOwnerDisplayModeOverrides(ownerA),
        readOwnerDisplayModeOverrides(ownerB),
      ])
    })
    const save = vi.spyOn(Storage.prototype, 'setItem')
    const raw = JSON.stringify({ property_display_modes: { Status: 'tags' } })
    try {
      storageEvent('metis:other', raw)
      storageEvent(keyB, raw, sessionStorage)
      storageEvent(null, null, sessionStorage)
      localStorage.setItem(keyA, raw)
      act(() => storageEvent(keyA, raw))
      expect(result.current.config.property_display_modes).toEqual({ Status: 'tags' })
      localStorage.setItem(keyB, raw)
      storageEvent(keyB, raw)
      localStorage.removeItem(keyB)
      storageEvent(keyB, null)
      localStorage.clear()
      act(() => storageEvent(null, null))
      expect(notices).toEqual([
        [ownerA, { Status: 'tags' }, {}],
        [ownerB, { Status: 'tags' }, { Status: 'tags' }],
        [ownerB, { Status: 'tags' }, {}],
        [null, {}, {}],
      ])
      expect(result.current.config.property_display_modes).toBeNull()
      expect(loadDisplayModeOverrides()).toEqual({})
      expect(localStorage.length).toBe(0)
      expect(save).toHaveBeenCalledTimes(2)
      unsubscribe()
      storageEvent(keyB, raw)
      expect(notices).toHaveLength(4)
    } finally {
      unsubscribe()
    }
  })

  it('retains persisted policy and unknown fields when another active config field changes', () => {
    const { result } = renderHook(() => useVaultConfig(ownerA))
    localStorage.setItem(keyA, '{"property_display_modes":{"Status":"future"},"future":{"version":2}}')

    act(() => { result.current.updateConfig('zoom', 1.2) })

    expect(JSON.parse(localStorage.getItem(keyA)!)).toEqual({
      property_display_modes: { Status: 'future' }, future: { version: 2 }, zoom: 1.2,
    })
  })
})
