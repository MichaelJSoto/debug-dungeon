/*
 * Programmer: Michael Soto
 * Date: 2026-12-15
 * Version: 1.1
 * Intent: Checks the CI workflow runs the browser tests as one job per Playwright project, only deploys from main after every test passes, keeps the Cloudflare secrets inside the deploy job, and checks the live site afterwards.
 * Decision: Plain text checks on ci.yml, split into one block per job, so a later edit that loosens the deploy gate or lets another job read a secret fails here before it reaches GitHub. The browser job's matrix is checked against the projects in playwright.config.ts itself, so a project added there without a CI job fails here.
 */
import { readFileSync } from 'node:fs'
import { describe, expect, test } from 'vitest'
import playwrightConfig from '../../playwright.config.ts'

const workflow = readFileSync(new URL('../../.github/workflows/ci.yml', import.meta.url), 'utf8')

// Splits the workflow's jobs section into one block of text per job, keyed by the job's name.
function jobs(text: string): Record<string, string> {
  const found: Record<string, string> = {}
  const section = text.slice(text.indexOf('\njobs:\n') + 7)
  let name = ''
  for (const line of section.split('\n')) {
    const start = /^ {2}([a-z][a-z0-9-]*):\s*$/.exec(line)
    if (start) {
      name = start[1]
      found[name] = ''
    } else if (name) {
      found[name] += `${line}\n`
    }
  }
  return found
}

const all = jobs(workflow)

// Reads the e2e job's matrix entries as project and browser pairs, in the order they are listed.
function matrixEntries(text: string): { project: string; browser: string }[] {
  return [...text.matchAll(/- project: ([a-z][a-z0-9-]*)\s*\n\s+browser: ([a-z]+)/g)].map(([, project, browser]) => ({ project, browser }))
}

describe('e2e job', () => {
  const e2e = all.e2e ?? ''

  // Checks the matrix holds exactly one job per Playwright project, each with that project's browser, and one failing job never cancels the others.
  test('e2eRunsOneJobPerProject', () => {
    const projects = (playwrightConfig.projects ?? []).map((project) => ({ project: project.name ?? '', browser: project.use?.defaultBrowserType ?? '' }))
    expect(projects.map((entry) => entry.project)).toEqual(['desktop', 'tablet', 'phone', 'webkit-phone', 'firefox-desktop'])
    expect(e2e).toMatch(/strategy:\s*\n\s+fail-fast: false\s*\n\s+matrix:\s*\n\s+include:/)
    expect(matrixEntries(e2e)).toEqual(projects)
    expect(e2e).toContain('npx playwright test --project=${{ matrix.project }}')
    expect(e2e).not.toContain('npm run test:e2e')
  })

  // Checks each job installs only its own browser, and only the system packages when the browser came from the cache.
  test('e2eInstallsOnlyItsBrowser', () => {
    expect(e2e).toMatch(/if: steps\.playwright-cache\.outputs\.cache-hit != 'true'\s*\n\s+run: npx playwright install --with-deps \$\{\{ matrix\.browser \}\}\n/)
    expect(e2e).toMatch(/if: steps\.playwright-cache\.outputs\.cache-hit == 'true'\s*\n\s+run: npx playwright install-deps \$\{\{ matrix\.browser \}\}\n/)
    expect(e2e).not.toMatch(/install[^\n]*chromium webkit firefox/)
  })

  // Checks the downloaded browsers are cached under a key made from the Playwright version and the job's browser.
  test('e2eCachesBrowsers', () => {
    expect(e2e).toMatch(/id: playwright-version\s*\n\s+run: echo "version=\$\(npx playwright --version \| cut -d' ' -f2\)" >> "\$GITHUB_OUTPUT"/)
    expect(e2e).toMatch(/uses: actions\/cache@v\d+\s*\n\s+id: playwright-cache\s*\n\s+with:\s*\n\s+path: ~\/\.cache\/ms-playwright\s*\n\s+key: playwright-\$\{\{ runner\.os \}\}-\$\{\{ steps\.playwright-version\.outputs\.version \}\}-\$\{\{ matrix\.browser \}\}\n/)
  })

  // Checks each job keeps its screenshots and report under its own project's name, so the jobs never overwrite each other's artifacts.
  test('artifactNamesArePerProject', () => {
    expect(e2e).toContain('name: screens-${{ matrix.project }}')
    expect(e2e).toContain('name: playwright-report-${{ matrix.project }}')
    expect(e2e).not.toMatch(/name: screens\s*\n/)
    expect(e2e).not.toMatch(/name: playwright-report\s*\n/)
  })
})

describe('deploy job', () => {
  const deploy = all.deploy ?? ''

  // Checks the deploy waits for both test jobs.
  test('runs only after the test and browser jobs pass', () => {
    expect(deploy).toMatch(/needs: \[test-and-build, e2e\]/)
  })

  // Checks a deploy only happens on a push to main, never on a branch or a pull request.
  test('runs only on a push to main', () => {
    expect(deploy).toContain("if: github.event_name == 'push' && github.ref == 'refs/heads/main'")
  })

  // Checks the deploy runs in the production environment, where the secrets live.
  test('uses the production environment', () => {
    expect(deploy).toMatch(/environment: production/)
  })

  // Checks two deploys never run at once and a running one is never cut off.
  test('deploys one at a time without cancelling a running deploy', () => {
    expect(deploy).toMatch(/concurrency:\s*\n\s+group: deploy\s*\n\s+cancel-in-progress: false/)
  })

  // Checks the deploy can only read the repository.
  test('can only read the repository', () => {
    expect(deploy).toMatch(/permissions:\s*\n\s+contents: read/)
  })

  // Checks the deploy reads both Cloudflare secrets.
  test('reads the Cloudflare token and account ID from secrets', () => {
    expect(deploy).toContain('${{ secrets.CLOUDFLARE_API_TOKEN }}')
    expect(deploy).toContain('${{ secrets.CLOUDFLARE_ACCOUNT_ID }}')
  })

  // Checks the build is stamped with the commit so the live version can be checked.
  test('builds with the commit in its version', () => {
    expect(deploy).toContain('npm run build')
    expect(deploy).toContain('GITHUB_SHA')
  })

  // Checks the deploy says what to set up, rather than failing, until the secrets exist.
  test('skips with a notice until the secrets are added', () => {
    expect(deploy).toContain('Deploy skipped: add CLOUDFLARE_API_TOKEN and CLOUDFLARE_ACCOUNT_ID to the production environment')
    expect(deploy).toContain('npx wrangler deploy')
  })
})

// Checks no job but deploy mentions either Cloudflare secret.
test('no other job can read the Cloudflare secrets', () => {
  const others = Object.entries(all).filter(([name]) => name !== 'deploy')
  expect(others.length).toBeGreaterThan(0)
  for (const [, text] of others) {
    expect(text).not.toContain('CLOUDFLARE_API_TOKEN')
    expect(text).not.toContain('CLOUDFLARE_ACCOUNT_ID')
  }
})

describe('smoke job', () => {
  const smoke = all.smoke ?? ''

  // Checks the live check runs after the deploy, and only when a deploy happened.
  test('runs after a deploy that went out', () => {
    expect(smoke).toMatch(/needs: deploy/)
    expect(smoke).toContain("if: needs.deploy.outputs.deployed == 'true'")
  })

  // Checks the live check runs the live project against the game's address.
  test('checks the live site at its address', () => {
    expect(smoke).toContain('npx playwright test --project=live')
    expect(smoke).toContain('LIVE_URL: https://dungeon.michaeljsoto.com')
  })
})
