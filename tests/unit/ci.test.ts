/*
 * Programmer: Michael Soto
 * Date: 2026-12-15
 * Version: 1.0
 * Intent: Checks the CI workflow only deploys from main after every test passes, keeps the Cloudflare secrets inside the deploy job, and checks the live site afterwards.
 * Decision: Plain text checks on ci.yml, split into one block per job, so a later edit that loosens the deploy gate or lets another job read a secret fails here before it reaches GitHub.
 */
import { readFileSync } from 'node:fs'
import { describe, expect, test } from 'vitest'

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
