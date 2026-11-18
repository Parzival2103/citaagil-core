import 'dotenv/config'
import os from 'node:os'
import path from 'node:path'
import { defineConfig, devices } from '@playwright/test'

const PORT = 3100
const STARTER_PORT = 3101
const baseURL = `http://127.0.0.1:${PORT}`
// `landing load --apply` escribe y poda fotos en FILES_DIR: el e2e usa su propia carpeta y nunca
// toca ./files de desarrollo. Va en `process.env` para que la CLI de los specs (render-pending,
// landing) y los dos servidores lean la misma carpeta.
const FILES_DIR = path.join(os.tmpdir(), 'citaagil-e2e-files')
process.env.FILES_DIR = FILES_DIR
// `E2E_REUSE_BUILD=1` usa el `.next` que ya hay (si existe) en vez de compilar: para repetir
// la corrida local sin cambios de código. Sin la variable, como siempre, compila primero.
const BUILD =
  process.env.E2E_REUSE_BUILD === '1' ? '(test -f .next/BUILD_ID || pnpm build)' : 'pnpm build'

export default defineConfig({
  testDir: './tests/e2e',
  globalSetup: './tests/e2e/global-setup.ts',
  timeout: 30_000,
  fullyParallel: false,
  workers: 1,
  projects: [
    { name: 'app', testIgnore: '**/onboarding/**' },
    { name: 'onboarding', testMatch: '**/onboarding/*.spec.ts', dependencies: ['app'] },
  ],
  use: {
    ...devices['iPhone 13'],
    // El descriptor de iPhone 13 pide WebKit; esta tarea solo instala Chromium.
    defaultBrowserType: 'chromium',
    baseURL,
  },
  webServer: [
    {
      // Playwright espera /api/health (2xx) antes de globalSetup. Ese endpoint
      // responde 503 sin latido, así que el mismo setup corre antes de `next start`.
      command: `${BUILD} && pnpm exec tsx -e "import setup from './tests/e2e/global-setup.ts'; setup().then(() => process.exit(0), (e) => { console.error(e); process.exit(1) })" && pnpm start -p ${PORT}`,
      url: `${baseURL}/api/health`,
      reuseExistingServer: false,
      timeout: 180_000,
      env: {
        DATABASE_URL: process.env.TEST_DATABASE_URL ?? '',
        FILES_DIR,
        APP_MODE: 'dev',
        PLAN: 'max',
        MAX_VENUES: '5',
        MAX_USERS: '20',
        // El origen del navegador es este puerto, no el APP_URL de desarrollo.
        APP_URL: baseURL,
        BETTER_AUTH_URL: baseURL,
      },
    },
    {
      // Segunda instalación sobre el mismo build y la misma base, con el plan Starter.
      // Espera a que el servidor principal responda para no competir por el build.
      command: `until curl -sf ${baseURL}/api/health >/dev/null; do sleep 1; done && pnpm start -p ${STARTER_PORT}`,
      url: `http://127.0.0.1:${STARTER_PORT}/api/health`,
      reuseExistingServer: false,
      timeout: 240_000,
      env: {
        DATABASE_URL: process.env.TEST_DATABASE_URL ?? '',
        FILES_DIR,
        APP_MODE: 'dev',
        PLAN: 'starter',
        MAX_VENUES: '1',
        MAX_USERS: '3',
        APP_URL: `http://127.0.0.1:${STARTER_PORT}`,
        BETTER_AUTH_URL: `http://127.0.0.1:${STARTER_PORT}`,
      },
    },
  ],
})
