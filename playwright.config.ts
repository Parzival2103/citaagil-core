import 'dotenv/config'
import { defineConfig, devices } from '@playwright/test'

const PORT = 3100
const baseURL = `http://127.0.0.1:${PORT}`

export default defineConfig({
  testDir: './tests/e2e',
  globalSetup: './tests/e2e/global-setup.ts',
  timeout: 30_000,
  fullyParallel: false,
  workers: 1,
  use: {
    ...devices['iPhone 13'],
    // El descriptor de iPhone 13 pide WebKit; esta tarea solo instala Chromium.
    defaultBrowserType: 'chromium',
    baseURL,
  },
  webServer: {
    // Playwright espera /api/health (2xx) antes de globalSetup. Ese endpoint
    // responde 503 sin latido, así que el mismo setup corre antes de `next start`.
    command: `pnpm build && pnpm exec tsx -e "import setup from './tests/e2e/global-setup.ts'; setup().then(() => process.exit(0), (e) => { console.error(e); process.exit(1) })" && pnpm start -p ${PORT}`,
    url: `${baseURL}/api/health`,
    reuseExistingServer: false,
    timeout: 180_000,
    env: {
      DATABASE_URL: process.env.TEST_DATABASE_URL ?? '',
      APP_MODE: 'dev',
      PLAN: 'max',
      MAX_VENUES: '5',
      MAX_USERS: '20',
      // El origen del navegador es este puerto, no el APP_URL de desarrollo.
      APP_URL: baseURL,
      BETTER_AUTH_URL: baseURL,
    },
  },
})
