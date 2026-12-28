import { defineConfig, devices } from '@playwright/test'

const { CI } = process.env
const url = 'http://localhost:4618/'

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  forbidOnly: !!CI,
  reporter: CI ? [['list'], ['github']] : 'list',
  timeout: 60_000,
  use: {
    baseURL: url,
    // The system's Chrome (GitHub's Ubuntu runners have it): no Playwright browser download. And in Playwright's bundled
    // headless Chromium, MapLibre's touch hint shows only now and then, so "no hint" checks would pass on any code.
    channel: 'chrome',
    // WebGL with no GPU (CI) takes SwiftShader, which Chrome no longer falls back to on its own
    launchOptions: { args: ['--enable-unsafe-swiftshader'] },
    trace: 'retain-on-failure',
  },
  projects: [
    { name: 'phone', use: { ...devices['Pixel 7'], channel: 'chrome' }, testIgnore: /wheel/ },
    { name: 'desktop', use: { ...devices['Desktop Chrome'], channel: 'chrome' }, testMatch: /wheel/ },
  ],
  webServer: {
    command: 'pnpm demo --strictPort',
    url,
    reuseExistingServer: !CI,
  },
})
