import { defineConfig, devices } from '@playwright/test'

/** Keyboard and mouse, and what is in the published files. */
const computerOnly = /(desktop|published)\.spec/

/**
 * Tests the real build, on the two kinds of phone and on a computer.
 * Each test gets its own copy of the site (see e2e/site.ts), so they can all run at once.
 * The browsers need installing once: npx playwright install chromium webkit
 */
export default defineConfig({
  testDir: 'e2e',
  globalSetup: './e2e/releases.ts',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  workers: process.env.CI ? '100%' : '75%',
  reporter: process.env.CI ? [['list'], ['github'], ['html', { open: 'never' }]] : 'list',
  // Far longer than anything needs, as a busy computer can hold a browser up for a while.
  timeout: 60_000,
  expect: { timeout: 10_000 },
  // Recording what happened takes longer than the tests themselves, so only do it for one that has failed.
  use: { actionTimeout: 15_000, trace: 'on-first-retry' },
  projects: [
    // Safari's engine, which is what the home screen app runs on.
    { name: 'iphone', use: devices['iPhone 17'], testIgnore: computerOnly },
    { name: 'android', use: devices['Pixel 7'], testIgnore: computerOnly },
    { name: 'desktop', use: devices['Desktop Chrome'], testMatch: computerOnly },
  ],
})
