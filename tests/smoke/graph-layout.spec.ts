import { expect, type Page, test } from '@playwright/test'
import fs from 'fs'
import path from 'path'
import { createFixtureVaultCopy, openFixtureVault, removeFixtureVaultCopy } from '../helpers/fixtureVault'

let tempVaultDir: string

async function showAllNotesAsGraph(page: Page): Promise<void> {
  await page.getByTestId('sidebar-top-nav').getByText('All Notes', { exact: true }).click()
  await page.evaluate(() => localStorage.setItem('ff_graph_layout', 'true'))
  await page.getByTestId('layout-menu-button').click()
  await page.getByTestId('layout-option-graph').click()
  await expect(page.getByTestId('graph-layout')).toBeVisible({ timeout: 5_000 })
}

/** Uncaught errors the page throws from now on, such as sigma failing to repaint a link. */
function collectPageErrors(page: Page): string[] {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  return errors
}

/** The centre of a node, read back from its label chip (the chip hangs just under the node). */
async function nodePoint(page: Page, title: string): Promise<{ x: number; y: number }> {
  const label = page.getByTestId('graph-label').filter({ hasText: title }).first()
  await expect(label).toBeVisible()
  const box = await label.boundingBox()
  if (!box) throw new Error(`No label for ${title}`)
  return { x: box.x + box.width / 2, y: box.y - 10 }
}

interface FixtureSetup {
  prepare?: (vaultDir: string) => void
  expectedReadyTitle?: string
}

/** Each test gets a fresh copy of the fixture vault, in Chromium only (the graph needs WebGL). */
function useFixtureVault({ prepare, expectedReadyTitle }: FixtureSetup = {}) {
  test.beforeEach(async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'chromium', 'WebGL canvas checks run in Chromium')
    tempVaultDir = createFixtureVaultCopy()
    prepare?.(tempVaultDir)
    await openFixtureVault(page, tempVaultDir, { expectedReadyTitle })
  })

  test.afterEach(() => {
    removeFixtureVaultCopy(tempVaultDir)
  })
}

test.describe('Graph layout', () => {
  useFixtureVault()

  test('draws the list as a graph and opens a clicked node in the right panel', async ({ page }) => {
    await showAllNotesAsGraph(page)
    const graph = page.getByTestId('graph-layout')
    await expect(graph).toHaveAttribute('data-node-count', /[1-9]/)
    await expect(page.getByTestId('kanban-panel-close')).toHaveCount(0)

    await page.waitForTimeout(1_500)
    const point = await nodePoint(page, 'Alpha Project')
    await page.mouse.click(point.x, point.y)
    await expect(page.getByTestId('kanban-panel-close')).toBeVisible()
    await expect(page.locator('[data-testid="graph-label"][data-selected="true"]')).toContainText('Alpha Project')

    const canvas = await page.getByTestId('graph-canvas').boundingBox()
    if (!canvas) throw new Error('No graph canvas')
    await page.mouse.click(canvas.x + 8, canvas.y + 8)
    await expect(page.getByTestId('kanban-panel-close')).toHaveCount(0)
  })

  test('opens in All links without a page error while the first links are drawn', async ({ page }) => {
    const errors = collectPageErrors(page)
    await showAllNotesAsGraph(page)
    await expect(page.getByTestId('graph-mode-links')).toHaveAttribute('aria-checked', 'true')
    await expect(page.getByTestId('graph-layout')).toHaveAttribute('data-node-count', /[1-9]/)
    await page.waitForTimeout(1_000)
    expect(errors).toEqual([])
  })

  test('drags a node without opening it, then focuses a clicked node until Escape', async ({ page }) => {
    await showAllNotesAsGraph(page)
    await page.waitForTimeout(2_500)
    const canvas = page.getByTestId('graph-canvas')
    const start = await nodePoint(page, 'Alpha Project')
    await page.mouse.move(start.x, start.y)
    await page.mouse.down()
    for (let step = 1; step <= 10; step += 1) await page.mouse.move(start.x + step * 12, start.y + step * 6)
    await page.mouse.up()
    await expect(page.getByTestId('kanban-panel-close')).toHaveCount(0)
    await expect(canvas).not.toHaveAttribute('data-focused-node', /.+/)
    const moved = await nodePoint(page, 'Alpha Project')
    expect(Math.hypot(moved.x - start.x, moved.y - start.y)).toBeGreaterThan(40)

    // Move off the node first: a hovered label may sit on another side of its node.
    const box = await canvas.boundingBox()
    if (!box) throw new Error('No graph canvas')
    await page.mouse.move(box.x + 8, box.y + 8)
    await page.waitForTimeout(2_500)
    const settled = await nodePoint(page, 'Alpha Project')
    await page.mouse.click(settled.x, settled.y)
    await expect(page.getByTestId('kanban-panel-close')).toBeVisible()
    await expect(canvas).toHaveAttribute('data-focused-node', /alpha-project\.md$/)
    await page.keyboard.press('Escape')
    await expect(canvas).not.toHaveAttribute('data-focused-node', /.+/)
  })
})

const CLUSTER_SIZE = 8

/** A group of notes that all link to each other, which Map mode names and outlines (it needs at least 5). */
function addLinkedCluster(vaultDir: string): void {
  const titles = Array.from({ length: CLUSTER_SIZE }, (_, index) => `Map Cluster ${index + 1}`)
  for (const title of titles) {
    const related = titles.filter((other) => other !== title).map((other) => `  - "[[${other}]]"`).join('\n')
    fs.writeFileSync(path.join(vaultDir, 'note', `${title.toLowerCase().replace(/ /g, '-')}.md`), `---\nIs A: Note\nRelated to:\n${related}\n---\n\n# ${title}\n`)
  }
}

/** A journal-style note linked to the cluster; the graph hides it until Dated notes is switched on. */
function addDatedNote(vaultDir: string): void {
  fs.writeFileSync(path.join(vaultDir, 'note', '2026-09-16.md'), '---\nIs A: Note\nRelated to:\n  - "[[Map Cluster 1]]"\n---\n\n# Daily 2026-09-16\n')
}

async function nodeCount(page: Page): Promise<number> {
  return Number(await page.getByTestId('graph-layout').getAttribute('data-node-count'))
}

async function paintedPixels(page: Page): Promise<number> {
  return page.getByTestId('graph-map-hulls').evaluate((canvas: HTMLCanvasElement) => {
    const context = canvas.getContext('2d')
    if (!context || canvas.width === 0) return 0
    const { data } = context.getImageData(0, 0, canvas.width, canvas.height)
    let painted = 0
    for (let offset = 3; offset < data.length; offset += 4) if (data[offset] !== 0) painted += 1
    return painted
  })
}

test.describe('Graph map mode', () => {
  useFixtureVault({
    prepare: (vaultDir) => {
      addLinkedCluster(vaultDir)
      addDatedNote(vaultDir)
    },
    expectedReadyTitle: 'Map Cluster 1',
  })

  test('switches to the Map, draws the group outlines and titles, and goes back without breaking the graph', async ({ page }) => {
    const errors = collectPageErrors(page)
    await showAllNotesAsGraph(page)
    await expect(page.getByTestId('graph-mode-links')).toHaveAttribute('aria-checked', 'true')
    await expect(page.getByTestId('graph-map-hulls')).toHaveCount(0)

    await page.getByTestId('graph-mode-map').click()
    await expect(page.getByTestId('graph-mode-map')).toHaveAttribute('aria-checked', 'true')
    await expect(page.getByTestId('graph-map-hulls')).toBeAttached()
    await expect.poll(() => paintedPixels(page), { message: 'the outline canvas has drawn pixels', timeout: 5_000 }).toBeGreaterThan(0)
    await expect(page.getByTestId('graph-map-title').first()).toBeAttached()
    await page.waitForTimeout(1_500)
    await expect(page.getByTestId('graph-canvas')).toBeVisible()

    await page.getByTestId('graph-mode-links').click()
    await expect(page.getByTestId('graph-map-hulls')).toHaveCount(0)
    await page.waitForTimeout(1_000)
    await expect(page.getByTestId('graph-layout')).toHaveAttribute('data-node-count', /[1-9]/)
    expect(errors).toEqual([])
  })

  test('hides dated notes until the legend switch turns them on', async ({ page }) => {
    await showAllNotesAsGraph(page)
    await expect(page.getByTestId('graph-layout')).toHaveAttribute('data-node-count', /[1-9]/)
    const hidden = await nodeCount(page)
    await page.getByTestId('graph-filter-menu-button').click()
    const toggle = page.getByTestId('graph-filter-dated-notes')
    await expect(toggle).toHaveAttribute('aria-checked', 'false')
    await toggle.click()
    await expect(page.getByTestId('graph-layout')).toHaveAttribute('data-node-count', String(hidden + 1))
  })

  test('renames a group by clicking its title: Enter saves, Escape cancels, an empty name restores', async ({ page }) => {
    await showAllNotesAsGraph(page)
    await page.getByTestId('graph-mode-map').click()
    const name = page.getByTestId('graph-map-title-name').first()
    await expect(name).toBeVisible({ timeout: 5_000 })
    const automatic = (await name.innerText()).trim()

    await name.click()
    await expect(page.getByTestId('graph-map-title-input')).toBeFocused()
    await page.keyboard.type('Cursos de IA')
    await page.keyboard.press('Escape')
    await expect(page.getByTestId('graph-map-title-name').first()).toHaveText(automatic)

    await page.getByTestId('graph-map-title-name').first().click()
    await page.keyboard.press('ControlOrMeta+A')
    await page.keyboard.type('Cursos de IA')
    await page.keyboard.press('Enter')
    await expect(page.getByTestId('graph-map-title-name').first()).toHaveText('Cursos de IA')
    await expect(page.getByTestId('kanban-panel-close')).toHaveCount(0)

    await page.getByTestId('graph-map-title-name').first().click()
    await page.keyboard.press('ControlOrMeta+A')
    await page.keyboard.press('Backspace')
    await page.keyboard.press('Enter')
    await expect(page.getByTestId('graph-map-title-name').first()).toHaveText(automatic)
  })
})

/** More dated notes for the timeline: a session and a week, both linked to the cluster. */
function addTimelineNotes(vaultDir: string): void {
  addDatedNote(vaultDir)
  fs.writeFileSync(path.join(vaultDir, 'note', '2026-10-02-kickoff.md'), '---\nIs A: Note\nRelated to:\n  - "[[Map Cluster 2]]"\n---\n\n# Kickoff session\n')
  fs.writeFileSync(path.join(vaultDir, 'note', '2026-W44.md'), '---\nIs A: Note\nRelated to:\n  - "[[Map Cluster 1]]"\n---\n\n# Week 44\n')
}

test.describe('Graph timeline mode', () => {
  useFixtureVault({
    prepare: (vaultDir) => {
      addLinkedCluster(vaultDir)
      addTimelineNotes(vaultDir)
    },
    expectedReadyTitle: 'Map Cluster 1',
  })

  test('shows the dated notes in topic lanes and opens a clicked dot in the right panel', async ({ page }) => {
    const errors: string[] = []
    page.on('pageerror', (error) => errors.push(error.message))
    await showAllNotesAsGraph(page)
    await page.getByTestId('graph-mode-timeline').click()
    await expect(page.getByTestId('graph-mode-timeline')).toHaveAttribute('aria-checked', 'true')

    const timeline = page.getByTestId('graph-timeline')
    await expect(timeline).toBeVisible({ timeout: 5_000 })
    await expect(timeline).toHaveAttribute('data-dot-count', '3')
    await expect(page.getByTestId('graph-timeline-lane').first()).toBeVisible()
    await expect(page.getByTestId('graph-canvas')).toHaveCount(0)
    await expect(page.getByTestId('kanban-panel-close')).toHaveCount(0)

    const kickoff = page.locator('[data-note-path$="2026-10-02-kickoff.md"]')
    await kickoff.hover()
    await expect(page.getByTestId('graph-timeline-tooltip')).toContainText('Kickoff session')
    await kickoff.click()
    await expect(page.getByTestId('kanban-panel-close')).toBeVisible()
    await expect(page.locator('[data-note-path$="2026-10-02-kickoff.md"][data-selected="true"]')).toHaveCount(1)

    await page.getByTestId('graph-timeline-lanes').click({ position: { x: 4, y: 4 } })
    await expect(page.getByTestId('kanban-panel-close')).toHaveCount(0)

    await page.getByTestId('graph-mode-links').click()
    await expect(page.getByTestId('graph-canvas')).toBeVisible()
    expect(errors).toEqual([])
  })
})

/** An old stray note and three weeks of daily notes after a long silence, all linked to the cluster and old enough to sit below the fixture notes in the list. */
function addStrayAndRecentNotes(vaultDir: string): void {
  const write = (file: string) => {
    const target = path.join(vaultDir, 'note', `${file}.md`)
    fs.writeFileSync(target, `---\nIs A: Note\nRelated to:\n  - "[[Map Cluster 1]]"\n---\n\n# Daily ${file}\n`)
    fs.utimesSync(target, new Date('2020-01-01'), new Date('2020-01-01'))
  }
  write('2026-01-12')
  for (let day = 1; day <= 21; day += 1) write(`2026-07-${String(day).padStart(2, '0')}`)
}

test.describe('Graph timeline range', () => {
  useFixtureVault({
    prepare: (vaultDir) => {
      addLinkedCluster(vaultDir)
      addStrayAndRecentNotes(vaultDir)
    },
    expectedReadyTitle: 'Map Cluster 1',
  })

  test('trims an old stray note off the axis and brings it back from the marker', async ({ page }) => {
    await showAllNotesAsGraph(page)
    await page.getByTestId('graph-mode-timeline').click()
    const timeline = page.getByTestId('graph-timeline')
    await expect(timeline).toHaveAttribute('data-dot-count', '21', { timeout: 5_000 })
    await expect(page.getByTestId('graph-timeline-earlier')).toContainText('1 earlier note')

    await page.getByTestId('graph-timeline-earlier').click()
    await expect(timeline).toHaveAttribute('data-dot-count', '22')
    await expect(page.getByTestId('graph-timeline-earlier')).toHaveCount(0)
  })
})
