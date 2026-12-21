/*
 * Programmer: Michael Soto
 * Date: 2026-12-21
 * Version: 1.7
 * Intent: Playwright settings for end-to-end tests against the built site, at laptop, tablet and phone sizes.
 * Decision: Tests run against vite preview of a fresh test-mode build (the production build plus the runner test page) on a fixed port, in Chromium, Safari's WebKit and Firefox, so they see what ships. When LIVE_URL is set (the smoke job after a deploy), the only project is live, which runs live.spec.ts against the real site with no local server; every other run leaves live.spec.ts out. Screen specs run three times (Desktop Chrome, Galaxy Tab S4, Pixel 7, all with touch where the device has it); the runner and arena specs test the Python worker and the arena drawing on bare test pages, and the typed spec boots the real Python worker, so they run once, on the desktop project. Two more projects play the game in Safari on an iPhone and in Firefox on a laptop, running only the specs that play a run and boot Python (play, typed, runner, resume), since those are where the browsers differ. CI writes the HTML report that the workflow keeps when a run fails, and a failed test keeps its trace since the first browser runs happen in CI. Version 1.7 (stage 6, Task 8): the iPhone project also runs the fight spec, where it measures only the UnboundLocalError word over the arena at 360 px, so that word is measured in Safari's WebKit as well as Chrome; the spec skips its other checks there.
 */
import { defineConfig, devices } from '@playwright/test'

/** The live site's address, set only by the smoke job after a deploy. */
const liveURL = process.env.LIVE_URL
const baseURL = liveURL ?? 'http://localhost:4173'
/** The live spec only runs against the real site. */
const LIVE_SPEC = /live\.spec\.ts/

export default defineConfig({
  testDir: 'tests/e2e',
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: { baseURL, trace: 'retain-on-failure' },
  webServer: liveURL
    ? undefined
    : {
        command: 'npm run build:e2e && npm run preview -- --port 4173 --strictPort',
        url: baseURL,
        reuseExistingServer: !process.env.CI,
      },
  projects: liveURL ? [{ name: 'live', use: { ...devices['Desktop Chrome'] }, testMatch: LIVE_SPEC }] : [
    { name: 'desktop', use: { ...devices['Desktop Chrome'] }, testIgnore: LIVE_SPEC },
    { name: 'tablet', use: { ...devices['Galaxy Tab S4'] }, testIgnore: /(runner|arena|typed|update|live)\.spec\.ts/ },
    { name: 'phone', use: { ...devices['Pixel 7'] }, testIgnore: /(runner|arena|typed|update|live)\.spec\.ts/ },
    { name: 'webkit-phone', use: { ...devices['iPhone 15'] }, testMatch: /(play|typed|runner|resume|fight)\.spec\.ts/ },
    { name: 'firefox-desktop', use: { ...devices['Desktop Firefox'] }, testMatch: /(play|typed|runner|resume)\.spec\.ts/ },
  ],
})
