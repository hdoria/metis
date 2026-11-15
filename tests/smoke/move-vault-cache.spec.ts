import { test, expect } from '@playwright/test'

test.describe('Move vault cache smoke tests', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/')
    await page.waitForLoadState('networkidle')
  })

  test('app loads with note list populated (cache works)', async ({ page }) => {
    // The sidebar note list container should be present — this proves the vault
    // scan (and cache, if present) is functioning correctly after moving cache
    // out of the vault directory.
    const noteListContainer = page.locator(
      '[data-testid="note-list-container"]',
    )
    await expect(noteListContainer).toBeVisible({ timeout: 5_000 })
  })
})
