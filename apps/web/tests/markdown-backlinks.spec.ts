import { expect, test } from '@playwright/test'
import { COLLAB_TOKEN } from '../playwright.config'

const auth = { authorization: `Bearer ${COLLAB_TOKEN}` }

test.use({ serviceWorkers: 'block' })

test('a Markdown link appears in the target note’s Backlinks after a browser reload', async ({ page, request }, testInfo) => {
  test.skip(!['chromium', 'webkit'].includes(testInfo.project.name), 'desktop properties layout')
  const stem = `markdown-backlink-${testInfo.project.name}-${Date.now()}`
  const target = `backlink-fixture/${stem}.md`
  const source = `backlink-fixture/${stem}-source.md`
  const sourceTitle = `Referring note ${stem}`
  const targetTitle = `Linked note ${stem}`
  const created: string[] = []
  const create = async (path: string, content: string) => {
    const response = await request.put(`/v1/files/${path}`, { headers: { ...auth, 'if-none-match': '*' }, data: content })
    expect(response.status()).toBe(201)
    created.push(path)
  }
  try {
    await create(target, `# ${targetTitle}\n`)
    await create(source, `# ${sourceTitle}\n\n[Target](${stem}.md)\n`)
    await page.addInitScript((token) => {
      window.METIS_REMOTE_URL = window.location.origin
      window.METIS_REMOTE_TOKEN = token
    }, COLLAB_TOKEN)
    await page.goto(`/?note=${encodeURIComponent(target)}`, { waitUntil: 'domcontentloaded' })
    await expect(page.locator('.bn-editor h1').first()).toHaveText(targetTitle, { timeout: 20_000 })
    await expect(page.getByTestId('breadcrumb-folder-path')).toHaveText('backlink-fixture')
    const open = page.getByRole('button', { name: 'Open the properties panel' })
    if (await open.count()) await open.first().click()
    const backlink = page.getByTestId('backlinks-list').getByRole('button', { name: sourceTitle })
    await expect(backlink).toBeVisible()
    await page.reload({ waitUntil: 'domcontentloaded' })
    await expect(backlink).toBeVisible({ timeout: 20_000 })
    await backlink.click()
    await expect(page.locator('.bn-editor h1').first()).toHaveText(sourceTitle)
  } finally {
    for (const path of created.reverse()) {
      const read = await request.get(`/v1/files/${path}`, { headers: auth })
      if (read.ok()) {
        await request.delete(`/v1/files/${path}`, { headers: { ...auth, 'if-match': read.headers().etag ?? '' } })
      }
    }
  }
})
