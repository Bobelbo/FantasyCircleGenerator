import { defineConfig } from '@playwright/test'

const baseURL = 'http://127.0.0.1:5187'
export default defineConfig({
  testDir: './e2e',
  use: {
    baseURL,
    viewport: { width: 1440, height: 900 },
    launchOptions: { executablePath: process.env.CHROMIUM_PATH },
    screenshot: 'only-on-failure',
  },
  webServer: {
    command: 'npm run build && npm run preview -- --host 127.0.0.1 --port 5187 --strictPort',
    url: baseURL,
  },
})
