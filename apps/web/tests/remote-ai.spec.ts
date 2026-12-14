import { expect, test } from '@playwright/test'
import type { AiChatRequest } from '../../../packages/protocol/src/index'
import { COLLAB_TOKEN } from '../playwright.config'

test.use({ serviceWorkers: 'block' })

test('the web chat discloses its provider and sends the active and cited note context', async ({ page }, testInfo) => {
  test.skip(!['chromium', 'webkit'].includes(testInfo.project.name), 'desktop chat layout')
  await page.addInitScript((token) => {
    window.METIS_REMOTE_URL = window.location.origin
    window.METIS_REMOTE_TOKEN = token
  }, COLLAB_TOKEN)
  await page.route('**/v1/ai/capabilities', (route) => route.fulfill({
    json: { available: true, provider: 'open_ai', model: 'fixture-model' },
  }))
  const turns: AiChatRequest[] = []
  await page.route('**/v1/ai/chat', (route) => {
    turns.push(route.request().postDataJSON() as AiChatRequest)
    return route.fulfill({
      contentType: 'text/event-stream',
      body: 'data: {"kind":"TextDelta","text":"The note is [[Heron]]."}\n\ndata: {"kind":"Done"}\n\n',
    })
  })
  await page.goto('/?note=welcome.md', { waitUntil: 'domcontentloaded' })
  await expect(page.locator('.bn-editor h1').first()).toHaveText('Welcome', { timeout: 20_000 })
  await page.getByTestId('ai-workspace-floating-button').click({ timeout: 15_000 })
  await expect(page.getByText(/shares this conversation.*with OpenAI/i)).toBeVisible()
  const input = page.getByTestId('agent-input')
  await input.click()
  await input.pressSequentially('Who owns [[Heron')
  await page.keyboard.press('Enter')
  await expect(input.getByTestId('inline-wikilink-chip')).toContainText('Heron')
  await page.getByTestId('agent-send').click()
  await expect(page.getByTestId('ai-panel')).toContainText('The note is')
  expect(turns).toHaveLength(1)
  expect(turns[0]).toMatchObject({ provider: 'open_ai', model: 'fixture-model' })
  expect(turns[0].message).toContain('Owned by [[people/ada]]')
  expect(turns[0].systemPrompt).toContain('A throwaway vault.')
  expect(turns[0].systemPrompt).not.toContain('Sketched the sync protocol.')
})
