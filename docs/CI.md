# Erra CI contract v1

Finerra, Gimerra and Filmerra use the same release rules, not the same business logic.
This document describes `.github/workflows/ci.yml`. It does not change repository
settings or make a check required by itself.

## What runs

| Event | `verify` | Upload / deploy |
| --- | --- | --- |
| Pull request targeting `main`, including forks | Full gate on the PR merge revision | Never |
| Push to this app's `main` | Same full gate on the pushed revision | Only after success, from this run |
| Manual **Run workflow**, on any branch | Same full gate | Never |
| Push to another branch or a tag | No run | Never |

There are no path filters or conditional test skips, so documentation-only PRs also
produce the required check. Replacing a PR commit cancels its older verification,
without cancelling a main deployment. Merge queues are not configured; if one is
adopted later, add and verify `merge_group` support before enabling it.

## Pinned tools and one local gate

- Runner: `ubuntu-24.04` (an OS label, not an immutable runner image).
- Node.js: **22.24.0** in `.nvmrc`; bundled npm: **10.9.9** in `packageManager`.
  CI checks both versions before installing. Update these together in a reviewed PR.
- `npm ci` uses the committed `package-lock.json`; no opportunistic lock updates.
- All three currently resolve `playwright-core` **1.66.1**. Install Chromium through
  that local package, not a floating `npx playwright` download or system Chrome.
- Actions are pinned to full commit SHAs with major-version comments. Review action
  updates explicitly; changing a tag alone will not update the pin.

POSIX shell setup (use the matching Node/npm versions in other shells):

```sh
nvm install && nvm use  # or install the exact .nvmrc version without nvm
npm ci
npx --no-install playwright-core install --with-deps chromium
export CHROMIUM_PATH="$(node --input-type=module -e 'import { chromium } from "playwright-core"; console.log(chromium.executablePath())')"
export GIMERRA_CHROME_PATH="$CHROMIUM_PATH"
npm run verify:ci
```

Linux may need permission to install browser OS libraries. The CI workflow uses the
same Chromium executable for every suite, even if the runner has another Chrome.
Only one deployable `dist` build is produced; Filmerra's existing upgrade test also
builds a deliberately different baseline under `.local`, not another deployment.

| App | `verify:ci` preserves |
| --- | --- |
| Finerra | Typecheck; quality/security/CSP/anti-slop lint; unit tests; build; all `verify:browser` suites; see its current `verify:ci` script for additions |
| Gimerra | Typecheck; ESLint; unit tests; JSON fixture; anti-slop; Erra token checksum; release metadata; build; all `test:browser` suites (original, AI resume, UX, file-only, inline Library, Erra adoption, borders and welcome, cross-profile file portability, numeric/data integrity, focused UX refinement, everyday task flow and identical-dist root/project-path welcome), plus `verify:a11y` native browser accessibility/onboarding checks |
| Filmerra | Existing `verify` (typecheck, ESLint, unit, JSON fixtures, anti-slop, build), then all `check:shell` scripts, including migration/upgrade, file safety and inline Library editing; see its current `verify:ci` script for additions |

No existing test or safety assertion is removed. `verify:a11y` uses the existing pinned browser/runtime with no network or new dependency. Optional external axe audits are manual diagnostics using the exact verified file described in [RELIABILITY.md](RELIABILITY.md), not a runtime or required download. Run narrower existing commands
while developing, then run the complete gate before asking to merge.

### Historical-build and manual release checks

The default gate preserves the existing upgrade/recovery coverage. It does not
pretend to have tested every historical public release. Finerra's optional
`FINERRA_PREVIOUS_DIST=/path/to/old/dist npm run verify:upgrade` specifically needs
the retained **pre-file-only browser-editing build**, not today's PR base. Filmerra
also retains its `FILMERRA_V1_DIST`, `FILMERRA_PRE_STANDARD_DIST`,
`FILMERRA_PRE_SAFETY_DIST`, `FILMERRA_PRE_FILE_ONLY_DIST` and
`FILMERRA_PRE_INLINE_DIST` options for the matching
historical fixtures. Gimerra uses `GIMERRA_PRE_FILE_ONLY_DIST=/path/to/old/dist npm run test:upgrade` for a genuine production build from before browser-only editing was removed. See [RELIABILITY.md](RELIABILITY.md) for the actual verified baseline, command and limitations. Run applicable actual-old-build checks for storage/schema releases; never manufacture a passing baseline or remove these scripts.

Browser tests use synthetic records and scripted pickers. Gimerra also uses native Chromium OPFS file handles and streams, with isolated browser contexts and explicit byte transfer. Optional `npm run test:cross-engine` separately exercises matching Chromium, Firefox and WebKit (see [RELIABILITY.md](RELIABILITY.md) for actual capability and scripted boundaries). OS file-picker prompts, physical devices, actual Safari/Edge and external cloud-folder synchronization remain manual checks. No local check implies cloud locks or simultaneous cross-device write safety. A local pass does not prove a GitHub-hosted run succeeded.

## Deployment safety

Verification has only `contents: read`, no secrets or Pages/OIDC write permission,
and checkout does not persist credentials. Fork PRs do not publish. The privileged
`deploy` job never checks out or runs app code and only accepts successful artifacts
from its own trusted `push` to `refs/heads/main` in the original repository. Each
verification attempt uploads a unique artifact name; its job output explicitly
selects that artifact on deployment and on a selective deployment rerun.

Deployments use a separate non-cancelling lock with `queue: max` (up to 100 pending
jobs), so a stale rerun cannot replace the only pending current-main deployment.
If that queue limit is reached, retry the latest main push run. Inside the lock, the workflow reads
main's current SHA and visibly skips a superseded revision (including an old run
rerun). A failed lookup fails closed. This check is not an atomic lock on the Git
branch; a newer main push can still arrive during deployment and will be tested in
its own run. Manual workflow dispatch verifies only. To retry a failed release,
rerun the original current-main push run; do not use a branch/manual run to deploy.
Artifacts expire after one day. Before expiry a failed deployment can be rerun on
its own; after expiry rerun **all jobs** to regenerate and reverify the artifact.

## Maintainer: enable merge protection after the first green PR

1. Publish this CI PR and wait for **CI / verify** to pass. Inspect the expanded
   steps, including Chromium checks; `deploy` should be skipped on the PR.
2. In repository Settings, create/update a branch ruleset or protection for `main`:
   require a pull request and status checks before merging; select **`verify`**
   from GitHub Actions (displayed under workflow **CI**). Use the actual green check
   shown by GitHub rather than typing an assumed combined workflow/job name.
3. Require the branch to be up to date if that is your chosen merge policy. Keep
   required checks enabled for maintainers too unless an explicit bypass is needed.
4. If an old `build` or `scaffold` check was required, replace it with `verify` only
   after the new check has appeared and passed. Avoid a stale required-check name.
5. Confirm protection with a PR containing a failing check: merging should be
   blocked; restore it, obtain a green check, then merge normally.
6. After merge, confirm the main push's `verify` and `deploy` both pass and open the
   existing Pages URL. Do not change Pages source, environment or secrets here.

Repository protection is an owner setting, not a workflow or documentation change. Until applicable protection is verified in the repository, CI reports failures but cannot by itself prevent a maintainer from pushing/merging directly. This reliability pass does not apply protection, merge a PR, or change live Pages settings. See [RELEASE.md](RELEASE.md) for the shared release checklist.

Reference: [GitHub Actions concurrency](https://docs.github.com/en/actions/how-tos/write-workflows/choose-when-workflows-run/control-workflow-concurrency).
