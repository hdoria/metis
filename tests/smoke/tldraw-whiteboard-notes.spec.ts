import fs from 'node:fs'
import path from 'node:path'
import { expect, test, type Locator, type Page } from '@playwright/test'
import { createFixtureVaultCopy, openFixtureVault, removeFixtureVaultCopy } from '../helpers/fixtureVault'
import { executeCommand, openCommandPalette } from './helpers'

let tempVaultDir: string

type TauriHarnessWindow = Window & typeof globalThis & {
  isTauri?: boolean
  __TAURI__?: unknown
  __TAURI_INTERNALS__?: {
    invoke?: () => Promise<never>
  }
}

const TAURI_CONTEXT_MENU_TEST = 'embedded tldraw context menu opens from a native right-click path'

// The lazy-load placeholder shares the class, so wait for the mounted board instead.
const LOADED_WHITEBOARD = '.tldraw-whiteboard:not(.tldraw-whiteboard--loading)'

test.beforeEach(async ({ page }, testInfo) => {
  testInfo.setTimeout(90_000)
  tempVaultDir = createFixtureVaultCopy()
  if (testInfo.title.includes('deferred whiteboards')) {
    const notePath = path.join(tempVaultDir, 'note/whiteboard-embed.md')
    const content = fs.readFileSync(notePath, 'utf8')
      .replace('Text above the board.', Array.from({ length: 100 }, (_, index) => `Paragraph ${index + 1} above the saved board.`).join('\n\n'))
      .replace('id="planning-map"', 'id="planning-map" height="420" width="640"')
    fs.writeFileSync(notePath, content)
  }
  if (testInfo.title === TAURI_CONTEXT_MENU_TEST) {
    await installTauriContextMenuHarness(page)
  }
  await openFixtureVault(page, tempVaultDir)
})

test.afterEach(async () => {
  removeFixtureVaultCopy(tempVaultDir)
})

async function openNote(page: Page, title: string): Promise<void> {
  await page.locator('[data-testid="note-list-container"]').getByText(title, { exact: true }).click()
  await expect(page.locator('.bn-editor')).toBeVisible({ timeout: 5_000 })
}

async function installTauriContextMenuHarness(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const harnessWindow = window as TauriHarnessWindow
    harnessWindow.isTauri = false
    harnessWindow.__TAURI__ = harnessWindow.__TAURI__ ?? {}
    harnessWindow.__TAURI_INTERNALS__ = {
      ...harnessWindow.__TAURI_INTERNALS__,
      invoke: async () => {
        throw new Error('No native bridge in context menu harness')
      },
    }
  })
}

async function toggleRawMode(page: Page, visibleSelector: '.bn-editor' | '.cm-content'): Promise<void> {
  await openCommandPalette(page)
  await executeCommand(page, 'Toggle Raw')
  await expect(page.locator(visibleSelector)).toBeVisible({ timeout: 5_000 })
}

async function getRawEditorContent(page: Page): Promise<string> {
  return page.evaluate(() => {
    type CodeMirrorHost = Element & {
      cmTile?: {
        view?: {
          state: {
            doc: {
              toString(): string
            }
          }
        }
      }
    }

    const host = document.querySelector('.cm-content') as CodeMirrorHost | null
    return host?.cmTile?.view?.state.doc.toString() ?? host?.textContent ?? ''
  })
}

async function hasSelectedEditorNode(page: Page): Promise<boolean> {
  return page.evaluate(() => document.querySelector('.ProseMirror-selectednode') !== null)
}

async function expectNoEditorNodeSelection(page: Page): Promise<void> {
  expect(await hasSelectedEditorNode(page)).toBe(false)
}

async function focusWhiteboardCanvas(page: Page): Promise<Locator> {
  const canvas = page.getByTestId('canvas')
  await expect(canvas).toBeVisible({ timeout: 20_000 })
  await canvas.click({ position: { x: 50, y: 50 } })
  return canvas
}

async function expectPaintedTldrawIcon(icon: Locator): Promise<void> {
  await expect(icon).toBeVisible({ timeout: 5_000 })
  const paintState = await icon.evaluate((element) => {
    const iconElement = element as HTMLElement
    const style = getComputedStyle(iconElement)
    const rect = iconElement.getBoundingClientRect()

    return {
      backgroundColor: style.backgroundColor,
      height: rect.height,
      inlineWebkitMask: iconElement.style.getPropertyValue('-webkit-mask'),
      maskImage: style.getPropertyValue('mask-image'),
      webkitMaskImage: style.getPropertyValue('-webkit-mask-image'),
      width: rect.width,
    }
  })

  expect(paintState.width).toBeGreaterThan(0)
  expect(paintState.height).toBeGreaterThan(0)
  expect(paintState.backgroundColor).not.toBe('rgba(0, 0, 0, 0)')
  expect([
    paintState.inlineWebkitMask,
    paintState.webkitMaskImage,
    paintState.maskImage,
  ].some((value) => value.trim() !== '' && value !== 'none')).toBe(true)
}

async function applyZoom(page: Page, percent: number): Promise<void> {
  await page.evaluate((pct) => {
    document.documentElement.style.setProperty('zoom', `${pct}%`)
    window.dispatchEvent(new Event('metis:zoom-change'))
  }, percent)
  await page.waitForTimeout(250)
}

test('tldraw whiteboard fences render as embedded canvases and remain Markdown-durable', async ({ page }) => {
  await openNote(page, 'Whiteboard Embed')

  await expect(page.locator(LOADED_WHITEBOARD)).toBeVisible({ timeout: 20_000 })
  await expect(page.locator('.tldraw-whiteboard .tl-container')).toBeVisible({ timeout: 20_000 })
  await expect(page.locator('.bn-editor')).toContainText('Text above the board.')
  await expect(page.locator('.bn-editor')).toContainText('Text below the board.')

  expect((await page.locator('.tldraw-whiteboard').boundingBox())!.height).toBe(520)
  const canvas = await focusWhiteboardCanvas(page)
  await page.getByTestId('tools.draw').click()
  await canvas.hover({ position: { x: 180, y: 180 } })
  await page.mouse.down()
  await canvas.hover({ position: { x: 280, y: 240 } })
  await page.mouse.up()
  await expect(page.locator('.tl-shape')).toHaveCount(1)
  await page.waitForTimeout(500)
  await toggleRawMode(page, '.cm-content')
  const rawAfterRichMode = await getRawEditorContent(page)

  // The current serializer omits default dimensions; assert the drawing and rendered size.
  const payload = rawAfterRichMode.match(/```tldraw id="planning-map"[^\n]*\n([\s\S]*?)\n```/)?.[1]
  expect(payload).toBeDefined()
  const snapshot = JSON.parse(payload!) as { store: Record<string, { typeName: string; type?: string }> }
  expect(Object.values(snapshot.store).filter((record) => record.typeName === 'shape'))
    .toEqual([expect.objectContaining({ type: 'draw' })])
  expect(rawAfterRichMode).not.toContain('@@METIS_TLDRAW')
  await toggleRawMode(page, '.bn-editor')
  await expect(page.locator('.tl-shape')).toHaveCount(1)
  expect((await page.locator('.tldraw-whiteboard').boundingBox())!.height).toBe(520)
})

test('embedded tldraw whiteboards follow Metis theme changes', async ({ page }) => {
  await openNote(page, 'Whiteboard Embed')

  const tldrawContainer = page.locator('.tldraw-whiteboard .tl-container').first()
  await expect(tldrawContainer).toBeVisible({ timeout: 20_000 })

  const initialMode = await tldrawContainer.evaluate((element) =>
    element.classList.contains('tl-theme__dark') ? 'dark' : 'light'
  )

  await page.getByTestId('status-theme-mode').click()
  const toggledMode = initialMode === 'dark' ? 'light' : 'dark'
  await expect(tldrawContainer).toHaveClass(
    toggledMode === 'dark' ? /tl-theme__dark/u : /tl-theme__light/u,
  )
  await expect(tldrawContainer).toHaveAttribute('data-color-mode', toggledMode)

  await page.getByTestId('status-theme-mode').click()
  await expect(tldrawContainer).toHaveClass(
    initialMode === 'dark' ? /tl-theme__dark/u : /tl-theme__light/u,
  )
  await expect(tldrawContainer).toHaveAttribute('data-color-mode', initialMode)
})

test('embedded tldraw toolbar and style panel icons keep a WebKit paint mask', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await openNote(page, 'Whiteboard Embed')

  const whiteboard = page.locator(LOADED_WHITEBOARD)
  await expect(whiteboard).toBeVisible({ timeout: 20_000 })

  await expectPaintedTldrawIcon(whiteboard.locator('.tlui-main-toolbar .tlui-icon').first())
  await expectPaintedTldrawIcon(whiteboard.locator('.tlui-style-panel .tlui-icon').first())
})

test('embedded tldraw interactions stay inside the whiteboard', async ({ page }) => {
  await openNote(page, 'Whiteboard Embed')

  const whiteboard = page.locator(LOADED_WHITEBOARD)
  await expect(whiteboard).toBeVisible({ timeout: 20_000 })

  const boardBox = await whiteboard.boundingBox()
  expect(boardBox).not.toBeNull()

  await page.mouse.click(boardBox!.x + boardBox!.width / 2, boardBox!.y + boardBox!.height / 2)
  await expectNoEditorNodeSelection(page)

  await page.getByTestId('tools.select').click()
  await expectNoEditorNodeSelection(page)

  const pageMenuButton = page.getByTestId('page-menu.button')
  const buttonBox = await pageMenuButton.boundingBox()
  expect(buttonBox).not.toBeNull()

  await pageMenuButton.click()

  const pageMenu = page.locator('.tlui-page-menu__wrapper')
  await expect(pageMenu).toBeVisible({ timeout: 5_000 })

  const menuBox = await pageMenu.boundingBox()
  expect(menuBox).not.toBeNull()
  expect(menuBox!.x).toBeGreaterThanOrEqual(boardBox!.x - 1)
  expect(menuBox!.x).toBeLessThanOrEqual(buttonBox!.x + 1)
  await expectNoEditorNodeSelection(page)

  await page.getByTestId('tools.more-button').click()
  const ellipseTool = page.getByTestId('tools.more.ellipse')
  await expect(ellipseTool).toBeVisible({ timeout: 5_000 })
  await ellipseTool.click()
  await expect(page.getByTestId('tools.ellipse')).toHaveAttribute('aria-pressed', 'true')
  await expectNoEditorNodeSelection(page)
})

test('embedded tldraw whiteboards can expand to a full-window workspace', async ({ page }) => {
  await openNote(page, 'Whiteboard Embed')

  const whiteboard = page.locator(LOADED_WHITEBOARD)
  await expect(whiteboard).toBeVisible({ timeout: 20_000 })
  const embeddedBox = await whiteboard.boundingBox()
  expect(embeddedBox).not.toBeNull()

  const fullscreenToggle = page.getByTestId('tldraw-whiteboard-fullscreen-toggle')
  await expect(fullscreenToggle).toBeVisible({ timeout: 5_000 })
  await fullscreenToggle.click()
  await expect(whiteboard).toHaveClass(/tldraw-whiteboard--fullscreen/u)

  const fullscreenBox = await whiteboard.boundingBox()
  const viewport = page.viewportSize()
  expect(fullscreenBox).not.toBeNull()
  expect(viewport).not.toBeNull()
  expect(fullscreenBox!.x).toBeLessThanOrEqual(8)
  expect(fullscreenBox!.y).toBeLessThanOrEqual(8)
  expect(fullscreenBox!.width).toBeGreaterThanOrEqual(viewport!.width - 16)
  expect(fullscreenBox!.height).toBeGreaterThanOrEqual(viewport!.height - 16)

  await page.getByTestId('tools.more-button').click()
  await expect(page.getByTestId('tools.more.ellipse')).toBeVisible({ timeout: 5_000 })
  await expect(whiteboard).toHaveClass(/tldraw-whiteboard--fullscreen/u)
  await expectNoEditorNodeSelection(page)

  await fullscreenToggle.click()
  await expect(whiteboard).not.toHaveClass(/tldraw-whiteboard--fullscreen/u)

  const restoredBox = await whiteboard.boundingBox()
  expect(restoredBox).not.toBeNull()
  expect(Math.abs(restoredBox!.height - embeddedBox!.height)).toBeLessThan(4)
})

test('embedded tldraw dialogs appear and release focus when closed', async ({ page }) => {
  await openNote(page, 'Whiteboard Embed')

  const whiteboard = page.locator(LOADED_WHITEBOARD)
  await expect(whiteboard).toBeVisible({ timeout: 20_000 })

  await focusWhiteboardCanvas(page)
  await page.getByTestId('main-menu.button').click()
  await page.getByTestId('main-menu.keyboard-shortcuts-button').click()

  const shortcutsDialog = page.locator('.tldraw-whiteboard .tlui-dialog__content')
  await expect(shortcutsDialog).toBeVisible({ timeout: 5_000 })
  await expect(shortcutsDialog).toContainText('Keyboard shortcuts')

  const dialogBox = await shortcutsDialog.boundingBox()
  const boardBox = await whiteboard.boundingBox()
  expect(dialogBox).not.toBeNull()
  expect(boardBox).not.toBeNull()
  expect(dialogBox!.x).toBeGreaterThanOrEqual(boardBox!.x)
  expect(dialogBox!.x + dialogBox!.width).toBeLessThanOrEqual(boardBox!.x + boardBox!.width)

  await page.getByTestId('dialog.close').click()
  await expect(shortcutsDialog).toHaveCount(0)

  await page.getByTestId('tools.select').click()
  await expect(page.getByTestId('tools.select')).toHaveAttribute('aria-pressed', 'true')
  await expectNoEditorNodeSelection(page)
})

test('embedded tldraw insert embed dialog opens without crashing the note', async ({ page }) => {
  await openNote(page, 'Whiteboard Embed')

  const whiteboard = page.locator(LOADED_WHITEBOARD)
  await expect(whiteboard).toBeVisible({ timeout: 20_000 })

  await focusWhiteboardCanvas(page)
  await page.getByTestId('main-menu.button').click()
  await page.getByTestId('main-menu.insert-embed').click()

  const embedDialog = page.locator('.tldraw-whiteboard .tlui-dialog__content')
  await expect(embedDialog).toBeVisible({ timeout: 5_000 })
  await expect(embedDialog).toContainText('Insert embed')
  await expect(page.locator('.error-boundary')).toHaveCount(0)

  const dialogBox = await embedDialog.boundingBox()
  const boardBox = await whiteboard.boundingBox()
  expect(dialogBox).not.toBeNull()
  expect(boardBox).not.toBeNull()
  expect(dialogBox!.x).toBeGreaterThanOrEqual(boardBox!.x)
  expect(dialogBox!.x + dialogBox!.width).toBeLessThanOrEqual(boardBox!.x + boardBox!.width)
})

test(TAURI_CONTEXT_MENU_TEST, async ({ page }) => {
  await openNote(page, 'Whiteboard Embed')

  const whiteboard = page.locator(LOADED_WHITEBOARD)
  await expect(whiteboard).toBeVisible({ timeout: 20_000 })
  const boardBox = await whiteboard.boundingBox()
  expect(boardBox).not.toBeNull()

  const canvas = page.getByTestId('canvas')
  await canvas.click({ position: { x: 160, y: 160 } })
  await canvas.click({ button: 'right', position: { x: 160, y: 160 } })

  const contextMenu = page.getByTestId('context-menu')
  await expect(contextMenu).toBeVisible({ timeout: 5_000 })
  const menuBox = await contextMenu.boundingBox()
  expect(menuBox).not.toBeNull()
  expect(menuBox!.x).toBeGreaterThanOrEqual(boardBox!.x - 1)
  expect(menuBox!.x + menuBox!.width).toBeLessThanOrEqual(boardBox!.x + boardBox!.width + 1)
  await expectNoEditorNodeSelection(page)

  await page.keyboard.press('Escape')
  await expect(contextMenu).toHaveCount(0)
})

test('embedded tldraw drawing remains usable while zoomed', async ({ page }) => {
  await openNote(page, 'Whiteboard Embed')
  await applyZoom(page, 110)

  const whiteboard = page.locator(LOADED_WHITEBOARD)
  await expect(whiteboard).toBeVisible({ timeout: 20_000 })
  const canvas = await focusWhiteboardCanvas(page)

  await page.getByTestId('tools.draw').click()

  const start = { x: 180, y: 180 }
  const end = { x: 300, y: 270 }
  await canvas.hover({ position: start })
  await page.mouse.down()
  await canvas.hover({ position: end })
  await page.mouse.up()

  const shape = page.locator('.tl-shape').first()
  await expect(shape).toBeVisible({ timeout: 5_000 })
})

test('deferred whiteboards preserve never-visited Markdown and remain mounted after proximity @smoke', async ({ page }) => {
  const runtimeRequests: string[] = []
  page.on('request', (request) => {
    if (request.url().includes('/src/components/TldrawWhiteboard.tsx')) runtimeRequests.push(request.url())
  })
  await openNote(page, 'Whiteboard Embed')
  const placeholder = page.locator('.tldraw-whiteboard--loading')
  await expect(placeholder).toHaveCount(1)
  const box = await placeholder.boundingBox()
  expect(box!.y).toBeGreaterThan(page.viewportSize()!.height + 600)
  expect(box!.height).toBe(420)
  await expect(page.locator('.tl-container')).toHaveCount(0)
  expect(runtimeRequests).toHaveLength(0)

  await toggleRawMode(page, '.cm-content')
  const raw = await getRawEditorContent(page)
  expect(raw).toContain('```tldraw id="planning-map" height="420" width="640"\n{}\n```')
  expect(raw).not.toContain('@@METIS_TLDRAW')
  expect(runtimeRequests).toHaveLength(0)

  await toggleRawMode(page, '.bn-editor')
  await page.locator('.tldraw-whiteboard').scrollIntoViewIfNeeded()
  await expect(page.locator('.tldraw-whiteboard .tl-container')).toBeVisible({ timeout: 20_000 })
  await page.locator('.bn-editor p').first().scrollIntoViewIfNeeded()
  await expect(page.locator('.tldraw-whiteboard .tl-container')).toHaveCount(1)
  expect(runtimeRequests).toHaveLength(1)
})

test('deferred whiteboards mount and restore before PDF output without visiting the board @smoke', async ({ page }) => {
  await openNote(page, 'Whiteboard Embed')
  await expect(page.locator('.tldraw-whiteboard--loading')).toHaveCount(1)
  await expect(page.locator('.tl-container')).toHaveCount(0)
  const printState = await page.evaluate(async () => {
    const modulePath = '/src/utils/notePdfExport.ts'
    const { printActiveNoteAsPdf } = await import(/* @vite-ignore */ modulePath)
    let state = { canvasMounted: false, boardId: '', loading: true }
    await printActiveNoteAsPdf({
      source: 'breadcrumb',
      print: () => {
        state = {
          canvasMounted: document.querySelector('.tldraw-whiteboard .tl-canvas') !== null,
          boardId: document.querySelector<HTMLElement>('.tldraw-whiteboard')?.dataset.boardId ?? '',
          loading: document.querySelector('.tldraw-whiteboard--loading') !== null,
        }
      },
    })
    window.dispatchEvent(new Event('afterprint'))
    return state
  })
  expect(printState).toEqual({ canvasMounted: true, boardId: 'planning-map', loading: false })
  await expect(page.locator('body')).not.toHaveClass(/metis-note-pdf-exporting/)
})
