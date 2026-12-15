/*
 * Programmer: Michael Soto
 * Date: 2026-12-15
 * Version: 1.5
 * Intent: Playwright settings for end-to-end tests against the built site, at laptop, tablet and phone sizes.
 * Decision: Tests run against vite preview of a fresh test-mode build (the production build plus the runner test page) on a fixed port, in Chromium, Safari's WebKit and Firefox, so they see what ships. Screen specs run three times (Desktop Chrome, Galaxy Tab S4, Pixel 7, all with touch where the device has it); the runner and arena specs test the Python worker and the arena drawing on bare test pages, and the typed spec boots the real Python worker, so they run once, on the desktop project. Two more projects play the game in Safari on an iPhone and in Firefox on a laptop, running only the specs that play a run and boot Python (play, typed, runner, resume), since those are where the browsers differ. CI writes the HTML report that the workflow keeps when a run fails, and a failed test keeps its trace since the first browser runs happen in CI.
 */
import { defineConfig, devices } from '@playwright/test'

const baseURL = 'http://localhost:4173'

export default defineConfig({
  testDir: 'tests/e2e',
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: { baseURL, trace: 'retain-on-failure' },
  webServer: {
    command: 'npm run build:e2e && npm run preview -- --port 4173 --strictPort',
    url: baseURL,
    reuseExistingServer: !process.env.CI,
  },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'] } },
    { name: 'tablet', use: { ...devices['Galaxy Tab S4'] }, testIgnore: /(runner|arena|typed|update)\.spec\.ts/ },
    { name: 'phone', use: { ...devices['Pixel 7'] }, testIgnore: /(runner|arena|typed|update)\.spec\.ts/ },
    { name: 'webkit-phone', use: { ...devices['iPhone 15'] }, testMatch: /(play|typed|runner|resume)\.spec\.ts/ },
    { name: 'firefox-desktop', use: { ...devices['Desktop Firefox'] }, testMatch: /(play|typed|runner|resume)\.spec\.ts/ },
  ],
})
