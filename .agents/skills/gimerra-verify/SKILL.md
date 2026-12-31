---
name: gimerra-verify
description: Final Definition-of-Done verification gate for Gimerra before completing any feature or release. Runs typecheck, lint, unit tests, anti-slop scan, JSON validation, production build, and Playwright browser regressions.
---

# Gimerra Verification Gate

Run the shared CI gate and confirm zero errors:
```bash
npm run verify:ci
```

## Spot-Check Checklist
- [ ] `check:erra` verifies exact vendored CSS; `test:erra` measures actual theme/tokens, unclipped selected values, long content, keyboard focus and responsive layout; `test:erra-borders` measures shared border roles and pointer versus keyboard focus at the production base path. See DESIGN.md for scoped exceptions.
- [ ] Light Mode & Dark Mode toggle cleanly with `#111111` ink on all bright fills and zero CSP violations.
- [ ] `320`, `390`, `768`, `960`, `1024`, `1200`, and `1440px` layouts show zero horizontal overflow, clean floating bottom dock below `1024px`, and desktop KPIs at `y=128px` (`min-h >= 156px`).
- [ ] Active tabs use `aria-current="page"`, toggles use `aria-pressed`, Library uses native `<th scope="row">` with explicit Edit actions, and dialogs trap/restore focus and dismiss on `Escape`.
- [ ] Refresh requires file reconnection before editing, preserving recovery and last selected tab with clean base URL.
- [ ] Legacy `gimme:*` and `gimerra:*` drafts migrate into `gimerra-working-copy` IndexedDB only after verified backup, leaving originals and sibling keys intact.
- [ ] Two-tab stale-close never rolls back newer active IDB data; stale replacement/discard fails closed; single-tab explicit reopen produces zero conflict alerts or version bumps.
- [ ] Delayed older disk-save completions never overwrite newer IDB revisions or report `Saved to file` prematurely.
- [ ] Create New refuses non-empty targets through commit; malformed UTF-8 / oversized blobs / dangerous keys / invalid canonical v1 fields are rejected cleanly.
- [ ] Direct-file save uses `keepExistingData: false`, fails closed on baseline read error, checks exact raw bytes before/during write, and verifies disk bytes after `close()`.
- [ ] AI Sync exports minimized JSON (omits `boughtPrice`/`gameStore`/`addedAt`/`updatedAt`/`settings`/`vocabularies.stores`), requires `datasetId`/`baseRevision`/`exportId`/`sessionId`, rejects duplicate/dangerous keys and stale sessions, and revalidates blank-only fills at apply time.

- [ ] Read-only preview, same-tab close/exit, refresh isolation, pending saves/AI/picker/volatile/recovery guards, unsupported browser edit blocking, exact raw recovery download/save-as, no editable sample/import bypass, exact clipboard fallback, progressive editor, active filter summary/reset, and EN/ID × light/dark × 320/390/1440 UX regressions in `scripts/browser/ux-comfort.mjs` (`npm run test:ux`; included in `npm run test:browser`).

- [ ] `test:file-portability` verifies native OPFS byte handoff between independent browser contexts, same/newer revision conflicts, unsupported-picker recovery and new-profile AI ticket rejection. `test:erra` checks only one responsive Library presentation mounts.
- [ ] `check:release` verifies package/lock/changelog metadata. Follow `docs/RELEASE.md` and `docs/RELIABILITY.md`; perform applicable genuine previous-build and manual device checks, distinguish measured limits, and do not use benchmark timings as a CI threshold.

- [ ] `test:erra-welcome`: welcome-only 60rem actual font threshold, 560px safe-centered card, matching border/spacing/controls, short-screen recovery scroll, keyboard, EN/ID, unsupported browser and exact recovery bytes.

- [ ] `npm run test:numeric-integrity` verifies exact valid/invalid price handling, no lossy import, terminal revision backup and safe reload (part of the full gate). Use optional `npm run test:cross-engine` for browser-engine compatibility; record capability and physical-device limits in `docs/RELIABILITY.md`.

- [ ] `test:portable-welcome`: identical dist serves all assets at `/` and `/gimerra/`, no PWA/SW output/registration, three normal welcome actions, native clean reload and Close/Switch journal preservation, demo isolation.
