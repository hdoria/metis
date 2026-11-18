import { expect, test, type Page } from '@playwright/test'
import fs from 'node:fs'
import path from 'node:path'
import { createFixtureVaultCopy, openFixtureVault, removeFixtureVaultCopy } from '../helpers/fixtureVault'
import { fixtureViewData } from '../helpers/fixtureKanbanCommands'

let root: string
const filename = 'work.yml'
const title = 'Project delivery'
const original = 'name: Project delivery\nfilters: { all: [{ field: type, op: equals, value: Note }] }\nsort: "title:asc"\n'
const viewPath = () => path.join(root, 'views', filename)
const notePath = () => path.join(root, 'note', 'note-b.md')
const read = (file: string) => fs.readFileSync(file, 'utf8')
const presentation = () => fixtureViewData(read(viewPath())).presentation
const mode = (page: Page) => page.getByRole('combobox', { name: 'Presentation' })
async function choose(page: Page, label: string, option: string) {
  await page.getByRole('combobox', { name: label }).click()
  await page.getByRole('option', { name: option, exact: true }).click()
}

test.beforeEach(() => {
  root = createFixtureVaultCopy()
  fs.mkdirSync(path.join(root, 'views'), { recursive: true })
  fs.writeFileSync(viewPath(), original)
})
test.afterEach(() => removeFixtureVaultCopy(root))

test('@smoke saves an explicitly enabled board and restores its order', async ({ page }) => {
  await openFixtureVault(page, root, { guardedKanban: true })
  await page.getByText(title, { exact: true }).first().click()
  await expect(mode(page)).toHaveText('List')
  expect(read(viewPath())).toBe(original)
  await choose(page, 'Presentation', 'Kanban')
  const board = page.getByRole('region', { name: 'Kanban' })
  await expect(board.getByRole('button', { name: 'Note B', exact: true })).toBeVisible()
  expect(presentation().kanban.columnOrder).toContain('Active')
  await board.getByRole('button', { name: 'Note B', exact: true }).click()
  await expect(page.locator('.bn-editor h1').first()).toHaveText('Note B')
  const before = read(notePath())
  await board.getByRole('button', { name: 'Move Note B', exact: true }).press('Enter')
  await page.getByRole('menuitem', { name: 'No value' }).press('Enter')
  await expect.poll(() => read(notePath())).toBe(before.replace('Status: Active\n', ''))
  await board.getByRole('button', { name: 'Column actions for Active' }).click()
  await page.getByRole('menuitem', { name: 'Move right' }).click()
  await expect.poll(() => presentation().kanban.columnOrder.indexOf('Active')).toBeGreaterThan(0)
  const order = presentation().kanban.columnOrder
  await choose(page, 'Presentation', 'List')
  await expect(mode(page)).toHaveText('List')
  expect(presentation().kanban.columnOrder).toEqual(order)
  await choose(page, 'Presentation', 'Kanban')
  await expect(mode(page)).toHaveText('Kanban')
  expect(presentation().kanban.columnOrder).toEqual(order)
})

const lane = (page: Page, name: string) => page.getByRole('region', { name, exact: true })
const card = (page: Page, column: string, name: string) => lane(page, column).getByRole('button', { name, exact: true })
const viewSelector = (page: Page) => page.getByText(title, { exact: true }).first()
function seedBoard(property = 'status', order = ['Active', 'Ready', null] as (string | null)[], view = original) {
  fs.writeFileSync(viewPath(), view + 'presentation:\n  type: kanban\n  future: portable\n  kanban:\n    future: retained\n    property: ' + property + '\n    columnOrder: ' + JSON.stringify(order) + '\n')
}
async function openBoard(page: Page, extra: Parameters<typeof openFixtureVault>[2] = {}) {
  await page.setViewportSize({ width: 1400, height: 800 })
  await openFixtureVault(page, root, { guardedKanban: true, ...extra })
  await viewSelector(page).click()
  await expect(mode(page)).toHaveText('Kanban')
}
async function notify(page: Page, vaultPath: string, paths: string[]) {
  await page.evaluate(async payload => {
    await window.__TAURI_INTERNALS__!.invoke('plugin:event|emit', { event: 'vault-changed', payload })
  }, { vaultPath, paths })
}

async function dragBetween(page: Page, title: string, destination: string, beforeDrop?: () => void) {
  const handle = page.getByRole('button', { name: 'Drag ' + title, exact: true })
  await handle.scrollIntoViewIfNeeded()
  const from = (await handle.boundingBox())!
  const to = (await lane(page, destination).boundingBox())!
  const scroll = (await page.locator('.note-list-kanban-scroll').boundingBox())!
  const x = Math.max(scroll.x + 5, Math.min(to.x + 22, scroll.x + scroll.width - 5))
  const y = Math.min(to.y + 64, to.y + to.height - 15)
  await page.mouse.move(from.x + 6, from.y + 6)
  await page.mouse.down()
  await page.mouse.move(from.x + 18, from.y + 8, { steps: 3 })
  await page.mouse.move(x, y, { steps: 5 })
  await expect(lane(page, destination)).toHaveAttribute('data-over', 'true')
  beforeDrop?.()
  await page.mouse.up()
}

test('@smoke moves by pointer and refuses a completed outside edit before the second drop', async ({ page }) => {
  seedBoard()
  const commands: string[] = []
  // Install before rendering so useRecentVaultWrites captures the controlled Date.now.
  await page.clock.setFixedTime(new Date('2026-01-02T12:00:00Z'))
  await openBoard(page, { beforeCommand: command => { commands.push(command) } })
  const source = read(notePath())
  await dragBetween(page, 'Note B', 'Ready')
  await expect(card(page, 'Ready', 'Note B')).toBeVisible()
  const written = read(notePath())
  expect(written).toBe(source.replace('Status: Active', 'Status: "Ready"'))
  const stamp = new Date('2020-01-02T03:04:05Z')
  fs.utimesSync(notePath(), stamp, stamp)
  const outside = written.replace('nothing else', 'someone else')
  expect(Buffer.byteLength(outside)).toBe(Buffer.byteLength(written))
  await dragBetween(page, 'Note B', 'Active', () => {
    fs.writeFileSync(notePath(), outside)
    fs.utimesSync(notePath(), stamp, stamp)
    expect(fs.statSync(notePath()).mtimeMs).toBe(stamp.getTime())
    expect(read(notePath())).toBe(outside)
  })
  await expect(page.getByText('Could not move Note B.', { exact: true })).toBeVisible()
  expect(commands.filter(cmd => cmd === 'move_kanban_card')).toHaveLength(2)
  expect(read(notePath())).toBe(outside)
  // A watcher update inside the prior successful write's four-second mark must still publish fresh bytes.
  const latest = outside.replace('Status: "Ready"', 'Status: "Fresh"')
  fs.writeFileSync(notePath(), latest)
  fs.utimesSync(notePath(), stamp, stamp)
  await page.clock.setFixedTime(new Date('2026-01-02T12:00:01Z'))
  await notify(page, root, ['note/note-b.md'])
  await expect(card(page, 'Fresh', 'Note B')).toBeVisible()
  expect(read(notePath())).toBe(latest)
  expect(commands.filter(cmd => cmd === 'move_kanban_card')).toHaveLength(2)
})

for (const empty of [false, true]) {
  test(`@smoke returns search focus to the ${empty ? 'empty' : 'populated'} board`, async ({ page }) => {
    seedBoard('status', ['Active', null], empty ? original.replace('value: Note', 'value: AbsentType') : original)
    await openBoard(page)
    const heading = page.getByRole('heading', { name: 'Kanban', exact: true })
    if (empty) await expect(page.locator('.note-list-kanban-open')).toHaveCount(0)
    else await expect(card(page, 'Active', 'Note B')).toBeVisible()
    const shortcut = await page.evaluate(() => /Mac/.test(navigator.platform) ? 'Meta+f' : 'Control+f')
    for (const key of ['Escape', shortcut]) {
      await page.getByTitle('Search notes', { exact: true }).click()
      const search = page.getByPlaceholder('Search notes...')
      await expect(search).toBeFocused()
      await search.press(key)
      await expect(search).toBeHidden()
      await expect(heading).toBeFocused()
    }
  })
}

test('@smoke filter removes moved card and focus stays on the board', async ({ page }) => {
  seedBoard('status', ['Active', 'Ready', null], original.replace('value: Note }', 'value: Note }, { field: status, op: equals, value: Active }'))
  await openBoard(page)
  await page.getByRole('button', { name: 'Move Note B', exact: true }).press('Enter')
  await page.getByRole('menuitem', { name: 'Ready' }).press('Enter')
  await expect(page.locator('.note-list-kanban-open', { hasText: 'Note B' })).toHaveCount(0)
  await expect.poll(() => page.evaluate(() => !!document.activeElement?.closest('.note-list-kanban'))).toBe(true)
  await card(page, 'Active', 'Note C').press('Enter')
  await expect(page.locator('.bn-editor h1').first()).toHaveText('Note C')
  await card(page, 'Active', 'Note C').focus()
  await page.keyboard.press('ArrowDown')
  await expect(card(page, 'Active', 'Note C')).toBeFocused()
  await page.keyboard.press('Control+a')
  await expect(page.getByText(/\d+ selected/i)).toHaveCount(0)
})

test('@smoke device-width and false capability display List without rewriting saved settings', async ({ page, context }) => {
  seedBoard()
  const originalBytes = read(viewPath())
  await openBoard(page)
  await page.setViewportSize({ width: 640, height: 780 })
  await expect(mode(page)).toHaveCount(0)
  await expect(page.getByTestId('note-list-container')).toBeVisible()
  await capture(page, 'narrow')
  await page.setViewportSize({ width: 1200, height: 780 })
  await expect(mode(page)).toHaveText('Kanban')
  const old = await context.newPage()
  await openFixtureVault(old, root, { guardedKanban: false })
  await viewSelector(old).click()
  await expect(old.getByTestId('note-list-container').getByText('Note B', { exact: true })).toBeVisible()
  await expect(mode(old)).toHaveCount(0)
  expect(read(viewPath())).toBe(originalBytes)
})

async function captureContrast(page: Page, name: string) {
  const colors = await page.evaluate(() => {
    const selectors = ['.note-list-kanban-field > span', '.note-list-kanban-empty', '.note-list-kanban-count', '.note-list-kanban-pending']
    return selectors.flatMap(selector => {
      const element = document.querySelector(selector)
      if (!element) return []
      let ancestor: Element | null = element
      while (ancestor && getComputedStyle(ancestor).backgroundColor === 'rgba(0, 0, 0, 0)') ancestor = ancestor.parentElement
      return [{ selector, color: getComputedStyle(element).color, background: ancestor && getComputedStyle(ancestor).backgroundColor }]
    })
  })
  fs.writeFileSync(test.info().outputPath('contrast-' + name + '.json'), JSON.stringify(colors, null, 2))
}

async function revealLane(page: Page, name: string) {
  const column = lane(page, name)
  await column.evaluate(async section => {
    section.scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'instant' })
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))
  })
  const viewport = (await page.locator('.note-list-kanban-scroll').boundingBox())!
  const box = (await column.boundingBox())!
  expect(box.x).toBeGreaterThanOrEqual(viewport.x)
  expect(box.x + box.width).toBeLessThanOrEqual(viewport.x + viewport.width)
}

async function capture(page: Page, name: string) {
  await page.screenshot({ path: test.info().outputPath('kanban-' + name + '.png'), animations: 'disabled' })
}
const longTitle = 'Release notes for the accessibility and editor compatibility review'
for (const theme of ['light', 'dark'] as const) {
  test('@smoke 300px ' + theme + ' panel, long titles, empty and incompatible lanes', async ({ page }) => {
    seedBoard()
    const readonlyFile = path.join(root, 'note', 'readonly.md')
    fs.writeFileSync(readonlyFile, '---\nIs A: Note\nStatus: Active\n---\n# ' + longTitle + '\n')
    fs.chmodSync(readonlyFile, 0o444)
    fs.writeFileSync(path.join(root, 'note', 'structured.md'), '---\nIs A: Note\nStatus: [one, two]\n---\n# Structured\n')
    await openBoard(page, { theme })
    await card(page, 'Active', 'Note B').click()
    await expect(page.locator('.bn-editor h1').first()).toHaveText('Note B')
    await expect(page.locator('html')).toHaveAttribute('data-theme', theme)
    await expect(card(page, 'Active', longTitle)).toBeVisible()
    await expect(page.getByRole('button', { name: 'Move ' + longTitle })).toHaveCount(0)
    const panel = await page.locator('.app__note-list').boundingBox()
    expect(panel?.width).toBe(300)
    await captureContrast(page, theme)
    await capture(page, theme)
    await page.getByRole('button', { name: 'Move Note B', exact: true }).click()
    await expect(page.getByRole('menuitem', { name: 'Ready' })).toBeVisible()
    await capture(page, theme + '-menu')
    await page.keyboard.press('Escape')
    await expect(lane(page, 'Ready')).toContainText('No notes')
    await revealLane(page, 'Ready')
    await capture(page, theme + '-empty')
    await revealLane(page, 'Incompatible')
    await expect(lane(page, 'Incompatible').getByRole('heading')).toBeInViewport({ ratio: 1 })
    await expect(card(page, 'Incompatible', 'Structured')).toBeInViewport({ ratio: 1 })
    await capture(page, theme + '-incompatible')
  })
}

test('@smoke a mounted owner watcher and a pull refresh the already-open board without writes', async ({ page }) => {
  const mounted = createFixtureVaultCopy()
  const file = path.join(mounted, 'note', 'mounted.md')
  const writes: string[] = []
  try {
    seedBoard()
    fs.writeFileSync(file, '---\nIs A: Note\nStatus: Open\nStage: Intake\n---\n# Mounted work\n')
    await openBoard(page, { mountedPaths: [mounted], beforeCommand: command => {
      if (['move_kanban_card', 'save_view_cmd'].includes(command)) writes.push(command)
    } })
    await expect(card(page, 'Open', 'Mounted work')).toBeVisible()
    fs.writeFileSync(file, read(file).replace('Open', 'Done'))
    await notify(page, mounted, ['note/mounted.md'])
    await expect(card(page, 'Done', 'Mounted work')).toBeVisible()
    seedBoard('Stage', ['Intake', null])
    await notify(page, root, ['views/' + filename])
    await expect(card(page, 'Intake', 'Mounted work')).toBeVisible()
    const pulled = read(file).replace('Intake', 'Review')
    fs.writeFileSync(file, pulled)
    await page.evaluate(() => {
      window.__mockHandlers!.git_pull = () => ({ status: 'updated', message: 'updated', updatedFiles: ['note/mounted.md'], conflictFiles: [] })
      window.__metisTest!.dispatchAppCommand!('vault-pull')
    })
    await expect(card(page, 'Review', 'Mounted work')).toBeVisible()
    expect(read(file)).toBe(pulled)
    expect(writes).toEqual([])
  } finally { removeFixtureVaultCopy(mounted) }
})

test('@smoke two browser pages observe an Inspector policy change for the mounted card owner', async ({ page, context }) => {
  const mounted = createFixtureVaultCopy()
  const file = path.join(mounted, 'note', 'mounted.md')
  const source = '---\nIs A: Note\nStage: Intake\n---\n# Mounted work\n'
  const writes: string[] = []
  try {
    fs.writeFileSync(file, source)
    seedBoard('Stage', ['Intake', 'Review', null])
    const layout = read(viewPath())
    const options = { mountedPaths: [mounted], beforeCommand: (cmd: string) => {
      if (['save_view_cmd', 'move_kanban_card'].includes(cmd)) writes.push(cmd)
    } }
    await openBoard(page, options)
    await expect(card(page, 'Intake', 'Mounted work')).toBeVisible()
    const editor = await context.newPage()
    await openBoard(editor, options)
    await card(editor, 'Intake', 'Mounted work').click()
    await expect(editor.locator('.bn-editor h1').first()).toHaveText('Mounted work')
    await page.evaluate(root => {
      const key = 'metis:vault-config:' + root
      const writes: string[] = []
      const notices: string[] = []
      const original = Storage.prototype.setItem
      Storage.prototype.setItem = function(k, value) {
        if (k === key) writes.push(value)
        original.call(this, k, value)
      }
      window.addEventListener('storage', event => { if (event.key === key && event.isTrusted) notices.push(key) })
      Object.assign(window, { policyWrites: writes, policyEvents: notices })
    }, mounted)
    await editor.evaluate(() => window.__metisTest!.dispatchAppCommand!('view-toggle-properties'))
    await editor.getByRole('button', { name: 'Change Stage type', exact: true }).click()
    await editor.getByTestId('display-mode-option-date').click()
    await expect(card(page, 'Incompatible', 'Mounted work')).toBeVisible()
    const receipts = await page.evaluate(() => ({
      writes: Reflect.get(window, 'policyWrites'), events: Reflect.get(window, 'policyEvents'),
    }))
    expect(receipts.writes).toEqual([])
    expect(receipts.events).toEqual(['metis:vault-config:' + mounted])
    expect(writes).toEqual([])
    expect(read(file)).toBe(source)
    expect(read(viewPath())).toBe(layout)
  } finally { removeFixtureVaultCopy(mounted) }
})

function gate() {
  let release!: () => void
  const pending = new Promise<void>(resolve => { release = resolve })
  return { pending, release }
}

test('@smoke property inspection and persistence wait for the observed View acknowledgement', async ({ page }) => {
  seedBoard()
  fs.writeFileSync(notePath(), read(notePath()).replace('Status: Active', 'Status: Active\nStage: Review'))
  const inspection = gate()
  const saving = gate()
  const writes: string[] = []
  await openBoard(page, { beforeCommand: async (name, args) => {
    if (name === 'inspect_kanban_cards' && (args as { property: string }).property === 'Stage') await inspection.pending
    if (name === 'save_view_cmd') { writes.push(name); await saving.pending }
  } })
  try {
    await choose(page, 'Group by', 'Stage')
    const field = page.getByRole('combobox', { name: 'Group by' })
    await expect(field).toHaveText('Status')
    await expect(field).toHaveAttribute('aria-disabled', 'true')
    await captureContrast(page, 'pending')
    await expect(card(page, 'Active', 'Note B')).toBeVisible()
    expect(writes).toEqual([])
    inspection.release()
    await expect.poll(() => writes.length).toBe(1)
    await expect(field).toHaveText('Status')
    expect(presentation().kanban.property).toBe('status')
    saving.release()
    await expect(card(page, 'Review', 'Note B')).toBeVisible()
    await expect(field).toHaveText('Stage')
    expect(presentation()).toMatchObject({ type: 'kanban', future: 'portable',
      kanban: { property: 'Stage', future: 'retained', columnOrder: ['Review', null] } })
  } finally { inspection.release(); saving.release() }
})

for (const externalFocus of [false, true]) {
  test('@smoke two inspection stages preserve ' + (externalFocus ? 'external focus' : 'card action focus'), async ({ page }) => {
    seedBoard()
    const refresh = gate()
    let holdInspection = false
    await openBoard(page, { beforeCommand: async name => {
      if (name === 'move_kanban_card') holdInspection = true
      if (name === 'inspect_kanban_cards' && holdInspection) await refresh.pending
    } })
    try {
      await page.getByRole('button', { name: 'Move Note B', exact: true }).press('Enter')
      await page.getByRole('menuitem', { name: 'Ready' }).press('Enter')
      await expect(card(page, 'Incompatible', 'Note B')).toBeVisible()
      await expect(page.getByRole('button', { name: 'Move Note B', exact: true })).toHaveCount(0)
      if (externalFocus) await mode(page).focus()
      refresh.release()
      await expect(card(page, 'Ready', 'Note B')).toBeVisible()
      if (externalFocus) await expect(mode(page)).toBeFocused()
      else await expect.poll(() => page.evaluate(() => {
        const active = document.activeElement
        return active?.matches('.note-list-kanban-heading') || active?.closest('[data-kanban-open]')?.textContent === 'Note B'
      })).toBe(true)
    } finally { refresh.release() }
  })
}
