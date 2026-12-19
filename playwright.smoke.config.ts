import { createHash } from 'node:crypto'
import { defineConfig } from '@playwright/test'

const checkoutHash = createHash('sha256').update(process.cwd()).digest().readUInt16BE(0)
const defaultPort = 42000 + checkoutHash % 12000
const baseURL = process.env.BASE_URL ?? `http://127.0.0.1:${defaultPort}`
const port = new URL(baseURL).port || String(defaultPort)
const reuseExistingServer = process.env.PLAYWRIGHT_REUSE_SERVER === '1'
const claudeCodeOnboardingStorageState = {
  cookies: [],
  origins: [
    {
      origin: baseURL,
      localStorage: [
        { name: 'metis:claude-code-onboarding-dismissed', value: '1' },
      ],
    },
  ],
}

export default defineConfig({
  testDir: './tests',
  timeout: 30_000,
  retries: 1,
  workers: 1,
  grep: /@smoke/,
  use: {
    baseURL,
    headless: true,
    storageState: claudeCodeOnboardingStorageState,
  },
  projects: [{ name: 'chromium', use: { browserName: 'chromium' } }],
  webServer: {
    command: `node scripts/playwright-smoke-server.mjs ${port}`,
    url: baseURL,
    reuseExistingServer,
    timeout: 30_000,
    stdout: 'pipe',
    stderr: 'pipe',
  },
})
