import path from 'node:path'
import { expect, type Locator, type Page, test } from '@playwright/test'
import { createFixtureVaultCopy, openFixtureVaultDesktopHarness, removeFixtureVaultCopy } from '../helpers/fixtureVault'

const EDIT_LINK = 'Edit link'
const HOVER_NOTE_TITLE = 'Hover Link Edit QA'
const HOVER_NOTE_PATH = path.join('note', 'hover-link-edit-qa.md')
const noteWith = (body: string) => `---\ntype: note\n---\n\n# ${HOVER_NOTE_TITLE}\n\n${body}\n`
const NOTE_CONTENT = noteWith('Left context [[Note B]] middle context [[Alpha Project]] right context')
const SAVED_NOTE_CONTENT = noteWith('Left context [[Note B]] middle context [[Note C]] right context')
const SAVED_NOTE_WITH_INSERTION = noteWith('Added Left context [[Note B]] middle context [[Note C]] right context')

type FixtureNote = { page: Page; vaultPath: string }

function wikilink(page: Page, text: string): Locator {
  return page.locator('.bn-editor .wikilink[data-target]').filter({ hasText: text })
}

async function seedHoverEditNote({ page, vaultPath }: FixtureNote) {
  await openFixtureVaultDesktopHarness(page, vaultPath, { expectedReadyTitle: 'Note B' })
  await page.evaluate(async ({ content, notePath }) => {
    const createNote = window.__mockHandlers?.create_note_content
    if (typeof createNote !== 'function') throw new Error('Fixture create-note handler is unavailable')
    await createNote({ path: notePath, content })
  }, { content: NOTE_CONTENT, notePath: path.join(vaultPath, HOVER_NOTE_PATH) })
  await openFixtureVaultDesktopHarness(page, vaultPath, { expectedReadyTitle: HOVER_NOTE_TITLE })
  await page.getByTestId('note-list-container').getByText(HOVER_NOTE_TITLE, { exact: true }).click()
  await expect(page.locator('.bn-editor .wikilink[data-target]')).toHaveCount(2)
}

async function savedNote({ page, vaultPath }: FixtureNote) {
  return page.evaluate(async (notePath) => {
    const readNote = window.__mockHandlers?.get_note_content
    return typeof readNote === 'function' ? readNote({ path: notePath }) : null
  }, path.join(vaultPath, HOVER_NOTE_PATH))
}

/** Retargets "Alpha Project" to "Note C"; the original link must stay until the pick. */
async function pickNoteCInOpenPicker(page: Page) {
  const query = page.getByRole('textbox', { name: EDIT_LINK })
  await expect(query).toHaveValue('Alpha Project')
  await query.fill('Note C')
  await expect(wikilink(page, 'Alpha Project')).toHaveCount(1)
  await expect(page.locator('.wikilink-menu span.truncate').first()).toHaveText('Note C')
  await query.press('Enter')
  await expect(query).toHaveCount(0)
}

async function expectEditedNote(page: Page) {
  await expect(wikilink(page, 'Note B')).toHaveText('Note B')
  await expect(wikilink(page, 'Note C')).toHaveText('Note C')
  await expect(wikilink(page, 'Alpha Project')).toHaveCount(0)
  for (const text of ['Left context', 'middle context', 'right context']) {
    await expect(page.locator('.bn-editor')).toContainText(text)
  }
}

async function typeAtNoteBodyStart(page: Page, text: string) {
  await page.locator('.bn-editor').evaluate((editor) => {
    const firstText = [...editor.querySelectorAll('p')].find((paragraph) => paragraph.textContent?.startsWith('Left context'))?.firstChild
    if (!(firstText instanceof Text)) throw new Error('Note body text is unavailable')
    ;(editor as HTMLElement).focus()
    window.getSelection()?.collapse(firstText, 0)
  })
  await page.keyboard.type(text)
}

async function placeCaretOnWikilink(link: Locator, placement: 'inside' | 'after') {
  await link.evaluate((element, position) => {
    element.closest<HTMLElement>('.bn-editor')?.focus()
    const range = document.createRange()
    if (position === 'inside') range.setStart(element, 0)
    else range.setStartAfter(element)
    range.collapse(true)
    const selection = window.getSelection()
    selection?.removeAllRanges()
    selection?.addRange(range)
  }, placement)
}

test.describe('editing a hovered or keyboard-selected wikilink', () => {
  let vaultPath = ''

  test.beforeEach(() => {
    test.setTimeout(70_000)
    vaultPath = createFixtureVaultCopy()
  })

  test.afterEach(() => {
    removeFixtureVaultCopy(vaultPath)
  })

  test('@smoke shows the edit action on a hovered wikilink', async ({ page }) => {
    await seedHoverEditNote({ page, vaultPath })
    const action = page.getByRole('button', { name: EDIT_LINK })
    await expect(action).toBeHidden()
    await wikilink(page, 'Alpha Project').hover()
    await expect(action).toBeVisible({ timeout: 1_000 })
    await page.locator('.bn-editor h1').first().hover()
    await expect(action).toBeHidden()
  })

  test('@smoke keeps the edit action while the pointer crosses the gap to it', async ({ page }) => {
    await seedHoverEditNote({ page, vaultPath })
    const link = wikilink(page, 'Alpha Project')
    await link.hover()
    const action = page.getByRole('button', { name: EDIT_LINK })
    await expect(action).toBeVisible({ timeout: 1_000 })

    const linkBox = await link.boundingBox()
    const actionBox = await action.boundingBox()
    if (!linkBox || !actionBox) throw new Error('expected link and action bounds')
    const start = { x: linkBox.x + linkBox.width / 2, y: linkBox.y }
    const end = { x: actionBox.x + actionBox.width / 2, y: actionBox.y + actionBox.height }
    const steps = 8
    for (let step = 1; step <= steps; step += 1) {
      const progress = step / (steps + 1)
      await page.mouse.move(start.x + (end.x - start.x) * progress, start.y + (end.y - start.y) * progress)
      await expect(action).toBeVisible()
    }
    await action.click()
    await expect(page.getByRole('textbox', { name: EDIT_LINK })).toHaveValue('Alpha Project')
  })

  test('@smoke retargets only the hovered link after an explicit pick and saves the note', async ({ page }) => {
    await seedHoverEditNote({ page, vaultPath })
    await wikilink(page, 'Alpha Project').hover()
    await page.getByRole('button', { name: EDIT_LINK }).click()
    await pickNoteCInOpenPicker(page)
    await expectEditedNote(page)

    await page.getByTestId('note-list-container').getByText('Note B', { exact: true }).click()
    await page.getByTestId('note-list-container').getByText(HOVER_NOTE_TITLE, { exact: true }).click()
    await expectEditedNote(page)
    await page.keyboard.press('Control+s')
    await expect.poll(() => savedNote({ page, vaultPath })).toBe(SAVED_NOTE_CONTENT)
  })

  test('@smoke leaves the hovered link untouched when the picker is cancelled', async ({ page }) => {
    await seedHoverEditNote({ page, vaultPath })
    await wikilink(page, 'Alpha Project').hover()
    await page.getByRole('button', { name: EDIT_LINK }).click()
    const query = page.getByRole('textbox', { name: EDIT_LINK })
    await query.fill('Note C')
    await query.press('Escape')
    await expect(query).toHaveCount(0)
    await expect(wikilink(page, 'Alpha Project')).toHaveText('Alpha Project')
    await expect(wikilink(page, 'Note C')).toHaveCount(0)
  })

  test('@smoke drops a hovered position once the note changes', async ({ page }) => {
    await seedHoverEditNote({ page, vaultPath })
    const action = page.getByRole('button', { name: EDIT_LINK })
    await wikilink(page, 'Alpha Project').hover()
    await expect(action).toBeVisible()

    await typeAtNoteBodyStart(page, 'Added ')
    await expect(action).toBeHidden()
    await expect(page.locator('.bn-editor')).toContainText('Added Left context')

    await wikilink(page, 'Alpha Project').hover()
    await action.click()
    await pickNoteCInOpenPicker(page)
    await expectEditedNote(page)
    await page.keyboard.press('Control+s')
    await expect.poll(() => savedNote({ page, vaultPath })).toBe(SAVED_NOTE_WITH_INSERTION)
  })

  test('@smoke opens the picker from the keyboard inside or after a wikilink', async ({ page }) => {
    await seedHoverEditNote({ page, vaultPath })
    const link = wikilink(page, 'Note B')
    for (const placement of ['inside', 'after'] as const) {
      await placeCaretOnWikilink(link, placement)
      await page.keyboard.press('Control+Shift+K')
      const query = page.getByRole('textbox', { name: EDIT_LINK })
      await expect(query).toHaveValue('Note B')
      await expect(query).toBeFocused()
      await page.keyboard.press('Escape')
      await expect(query).toHaveCount(0)
      await expect(link).toHaveText('Note B')
    }
  })
})
