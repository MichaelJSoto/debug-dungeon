<!--
Programmer: Michael Soto
Date: 2026-12-15
Version: 1.1
Intent: How Debug Dungeon goes live at dungeon.michaeljsoto.com, the one-time setup that turns deploys on, and the two Cloudflare settings the live site depends on.
Decision: Plain steps a reader can follow once, in order, with what success looks like and what to do if the custom domain or a deploy goes wrong.
-->

# Deploying Debug Dungeon

The game is a static site served by Cloudflare at https://dungeon.michaeljsoto.com. GitHub Actions publishes it, and only after every test passes.

## How a change goes live

1. A pull request merges into `main`.
2. CI runs the unit and screen tests, the build checks and the browser tests (Chrome, Safari and Firefox).
3. If both test jobs pass, the `deploy` job builds the site stamped with the commit (for example `0.3.0+1a2b3c4`) and runs `wrangler deploy`. Only one deploy runs at a time, and a running deploy is never cancelled.
4. The `smoke` job then checks the live site: the security headers, cross-origin isolation, the version in `/version.json`, how Pyodide is served, that test pages return 404, and that the first day reaches the first fight. It waits up to 60 seconds for the new version to reach every Cloudflare location first.

Pushes to other branches and pull requests run the tests only. They never deploy.

Players with the game open get the note "A new version of Debug Dungeon is out. Reload to play it, and your run picks up where you left off." the next time a part of the game loads, so nobody loses a run to a deploy.

## One-time setup

Until these steps are done, the `deploy` job finishes with the notice "Deploy skipped: add CLOUDFLARE_API_TOKEN and CLOUDFLARE_ACCOUNT_ID to the production environment" and nothing goes live. CI stays green.

1. **Make the API token.** In the Cloudflare dashboard, open **Manage account > Account API tokens** and select **Create Token**. Pick the **Edit Cloudflare Workers** template. Under **Account Resources** choose your account, and under **Zone Resources** choose **Specific zone > michaeljsoto.com**. Name it `debug-dungeon deploy`, create it, and copy the token. Cloudflare shows it only once.
2. **Find the account ID.** On the michaeljsoto.com overview page, the **API** box on the right shows the account ID. Copy it.
3. **Make the production environment.** In the debug-dungeon repository on GitHub, open **Settings > Environments > New environment** and name it `production`. Under **Deployment branches and tags**, choose **Selected branches and tags** and add `main`, so no other branch can use the secrets.
4. **Add the two secrets to that environment.** In the `production` environment, under **Environment secrets**, add `CLOUDFLARE_API_TOKEN` (the token) and `CLOUDFLARE_ACCOUNT_ID` (the account ID).
5. **Turn on the two Cloudflare settings** in [the next section](#two-cloudflare-settings-this-repository-doesnt-hold). Without the first one, the smoke job fails.
6. **Run it.** The next merge to `main` deploys. To deploy without a new merge, open the latest CI run on `main` in the **Actions** tab and select **Re-run all jobs**.

The first deploy creates the `debug-dungeon` Worker, the DNS record for `dungeon` and its certificate. The certificate can take a few minutes, so if the smoke job fails on the first deploy only because the site isn't answering yet, re-run it once.

## Two Cloudflare settings this repository doesn't hold

Both are set by hand for michaeljsoto.com in the Cloudflare dashboard. A deploy never creates or changes them, so set them again if the domain ever moves to another Cloudflare account.

1. **Keep the analytics script off the game.** Open **Rules > Overview** and, beside **Configuration Rules**, select **Create rule**. Name it `No analytics script on Debug Dungeon`, set it to match when **Hostname** equals `dungeon.michaeljsoto.com`, add **Disable Real User Monitoring (RUM)**, and deploy the rule. Cloudflare Web Analytics is on for michaeljsoto.com and would add its script to the game's pages too. The game's Content Security Policy blocks that script, which logs a console error and fails the smoke job.
2. **Send http to https.** Open **SSL/TLS > Edge Certificates** and turn on **Always Use HTTPS**. Typed rounds need cross-origin isolation, which browsers allow only on a secure page, so on plain http the game says they won't work. This setting covers the whole domain, so it applies to the main site as well. No test checks it: after a change, open http://dungeon.michaeljsoto.com and make sure the address turns into https.

If the smoke job fails on a console error that names `cloudflareinsights`, check that the rule is still there and active before changing any code.

## If the custom domain isn't created

`wrangler.jsonc` asks for `dungeon.michaeljsoto.com` as a custom domain. If the deploy log says the token can't add it, or a DNS record named `dungeon` already exists, add it by hand once:

1. Delete any existing `dungeon` DNS record on michaeljsoto.com.
2. In the dashboard, open **Workers & Pages > debug-dungeon > Settings > Domains & Routes**, select **Add > Custom domain**, and enter `dungeon.michaeljsoto.com`.

Later deploys keep the domain without changing it.

## Going back to an earlier version

In the dashboard, open **Workers & Pages > debug-dungeon > Deployments**, pick the earlier version and select **Rollback**. Then fix the problem on a branch, and the next merge deploys the fix as usual.

## Cost

Static asset requests on Workers are free and unlimited on the free plan. The limits that matter are 25 MiB per file and 20,000 files per version; `npm run check:dist` fails CI before a deploy would break either one.
