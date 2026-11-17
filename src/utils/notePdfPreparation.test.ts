import { describe, expect, it, vi } from 'vitest'
import { prepareNotePdfExport, registerNotePdfPreparation } from './notePdfPreparation'

describe('note PDF preparation', () => {
  it('prepares only participants within the active export root and waits for all', async () => {
    const root = document.createElement('div')
    const board = document.createElement('div')
    root.append(board)
    let ready!: () => void
    const preparation = new Promise<void>((resolve) => { ready = resolve })
    const outside = vi.fn(async () => {})
    const unregister = registerNotePdfPreparation(board, () => preparation)
    const unregisterOutside = registerNotePdfPreparation(document.createElement('div'), outside)
    let finished = false
    const exporting = prepareNotePdfExport(root).then(() => { finished = true })
    await Promise.resolve()
    expect(finished).toBe(false)
    expect(outside).not.toHaveBeenCalled()
    ready()
    await exporting
    expect(finished).toBe(true)
    unregister()
    unregisterOutside()
  })
  it('does not activate an unregistered board or load anything for an ordinary note', async () => {
    const root = document.createElement('div')
    const prepare = vi.fn(async () => {})
    const unregister = registerNotePdfPreparation(root, prepare)
    unregister()
    await prepareNotePdfExport(root)
    expect(prepare).not.toHaveBeenCalled()
  })
})
