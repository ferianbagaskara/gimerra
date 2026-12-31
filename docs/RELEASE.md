# Erra release policy

This repository uses the shared Erra release policy without changing application-specific data or business rules. `package.json` is the only authority for the app release version; `package-lock.json` mirrors it (both its top-level and root package versions). Gimerra does not presently display a separate app release number in its UI. JSON `schemaVersion: 1` and AI Sync `contractVersion: 1` are independent compatibility contracts, not app marketing/release versions.

## Versioning and changelog

- Use stable Semantic Versioning (`MAJOR.MINOR.PATCH`). Within the current `0.x` early-development series, still explain breaking behavior, compatible features and fixes explicitly. After the stable `1.0.0` contract, use major for breaking compatibility, minor for backward-compatible features and patch for backward-compatible fixes. Never conflate a package bump with a data migration.
- Record notable changes under `## [Unreleased]` in [CHANGELOG.md](../CHANGELOG.md). Include concrete user-facing behavior, compatibility changes and relevant test/safety outcomes. Do not fabricate older release dates, tagged versions or published history from commit labels.
- When the owner chooses an explicit release, prepare a release PR: choose the version, update package and lock metadata together (`npm version <version> --no-git-tag-version` with the pinned npm, then inspect the diff), move the released notes to `## [version] - YYYY-MM-DD` using the actual release date, and keep an Unreleased heading for subsequent work. Check `npm run check:release` and the full gate. A normal reliability or feature PR need not bump the package version.
- No tag, GitHub Release, merge, deployment, or repository settings change is implied by editing a changelog. Explicit release decisions belong to the owner; ordinary main pushes are continuously deployed by the existing CI contract, not automatically turned into named releases.

## Release checklist

### Before review/merge

- [ ] Confirm exact current `main` base, intended scope and compatibility/migration impact. Preserve source JSON and prior raw recovery on any storage change.
- [ ] Update changelog and affected README, design/PRD, recovery docs and tests. For a named release only, agree the app version and keep package/lock metadata in sync.
- [ ] Use `.nvmrc`, locked npm/dependencies and matching Chromium; run `npm run verify:ci` on the production build. Review failing checks rather than suppressing assertions. For storage/schema changes, exercise a genuine prior production build (`npm run test:upgrade`, see [RELIABILITY.md](RELIABILITY.md)); never substitute a current build as the old version.
- [ ] Run [the manual reliability matrix](RELIABILITY.md) for affected device/browser/storage flows, including synthetic backup and verified file transfer. Record actual hardware/browser/provider and results or explicitly state what remains untested.
- [ ] Inspect regression evidence and generated asset paths at `/gimerra/`; confirm no schema, CSP, file-only, AI Sync, privacy, or responsive regression.
- [ ] Open a reviewable PR; `CI / verify` must pass on the reviewed/merged revision. Do not merge on a red, missing or stale required check. Owner configures branch protection independently (see [CI.md](CI.md)).

### After owner-approved merge/release

- [ ] Verify the current main push's `verify` and `deploy` jobs complete successfully; the deploy job must publish that run's verified artifact, not a stale or manual-branch build.
- [ ] Run `npm run test:portable-welcome` against the built artifact at root and project prefix; confirm no PWA assets/registrations and normal three-action welcome.
- [ ] Open the real GitHub Pages URL; confirm Vite assets load, welcome screen opens, supported file/recovery gates are correct, and a small synthetic linked-file edit saves/readbacks. Do not claim a hosted deployment from a local build alone.
- [ ] If a named release was explicitly approved, ensure any tag/release points to the verified main commit and exact chosen version/changelog. Keep release notes and user-facing compatibility instructions available.
- [ ] If a failure occurs, stop editing test data, preserve original/downloaded recovery files, diagnose and correct in a reviewed PR. Prefer a tested forward fix or revert of the responsible source change; do not clear browser data, overwrite user JSON, downgrade schema blindly, or deploy an unverified artifact.

## Stable v1.0 readiness (not a release)

The current app version stays at `0.1.0`. A candidate may be considered for stable 1.0 only after the owner reviews the following, not merely because the local build is green:

- [ ] Reviewed full CI gate and `test:cross-engine` evidence; exact current-main deployment verification.
- [ ] Required `verify` status/PR merge protection confirmed by the repository owner.
- [ ] Physical Windows/macOS/mobile compatibility, native OS file picker and permission checks, sequential latest-file transfer/recovery and an actual cloud-provider sync test where relevant. Record limitations clearly rather than claiming unsupported editing.
- [ ] User-facing data safety, stricter imported-number boundary, upgrade/recovery and optional AI Sync instructions checked; no schema or public API changes mislabeled as compatible.
- [ ] Explicit owner approval of release version, license decision if desired, changelog and versioned tag after merge. Do not create a tag/release before approval.

## Future per-app origin isolation (separate owner decision)

`https://ferianbagaskara.github.io/finerra/`, `/gimerra/` and `/filmerra/` share an origin. Namespaced localStorage/IndexedDB keys avoid accidental collisions but are **not** a browser security boundary: same-origin application code can reach sibling storage. Separate HTTPS hostnames create an actual origin boundary. No DNS, domain, Pages configuration or automatic data migration is part of this release candidate.

Before any owner-approved domain/origin change:

1. Verify ownership and HTTPS for the approved app-specific hostname. Inventory every supported old-origin session and any unreconciled/retained recovery before changing traffic; explain the migration and keep the old origin reachable during the backup window.
2. On each device/profile, wait for **Saved to file**, read back the exact linked file, download the latest independent backup plus each important recovery copy, and record dataset ID, revision and SHA-256. Do not resolve an unresolved conflict by blindly overwriting either side. Close the old sessions and keep the files separate.
3. Open that exact latest JSON on the new origin using its explicit file picker. Check the ID/revision/hash and sampled fields, then verify an intentional test edit and readback on synthetic data. Browser preferences, recovery entries, linked handles and pending AI identity do not automatically transfer between origins. Recreate settings and start a fresh AI export if needed.
4. Only redirect/retire the old origin after users have time to export their recovery; an early redirect could strand recovery stored on the old origin. Keep recovery instructions and an owner-approved rollback/handoff plan. Rollback never means clearing browser storage or overwriting newer JSON.
