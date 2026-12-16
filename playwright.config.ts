import { defineConfig } from '@playwright/test'

export default defineConfig({
  testDir: './tests',
  // Run one WebGL scene at a time on software-rendered Chrome.
  workers: 1,
  timeout: 90000,
  expect: { timeout: 15000 },
  use: {
    baseURL: 'http://127.0.0.1:4197',
    channel: process.env.PW_CHANNEL || 'chrome',
    viewport: { width: 960, height: 600 },
    launchOptions: { args: ['--enable-unsafe-swiftshader'] },
    screenshot: 'only-on-failure',
  },
  webServer: {
    command: 'npm run preview -- --host 127.0.0.1 --port 4197 --strictPort',
    url: 'http://127.0.0.1:4197',
  },
})
