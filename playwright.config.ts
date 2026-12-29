import { defineConfig } from '@playwright/test'
const startServer = !!process.env.CI && !process.env.TEST_URL
const baseURL = process.env.TEST_URL || (startServer ? 'http://127.0.0.1:3000' : 'http://localhost:3000')
export default defineConfig({
  webServer: startServer
    ? {
        command: 'npm start -- --hostname 127.0.0.1',
        url: baseURL + '/robots.txt',
        timeout: 60000,
      }
    : undefined,
  testDir: 'tests',
  testMatch: '**/*.spec.ts',
  workers: 1,
  timeout: 60000,
  expect: { timeout: 12000 },
  use: {
    baseURL,
    channel: process.platform === 'win32' ? 'msedge' : undefined,
  },
})
