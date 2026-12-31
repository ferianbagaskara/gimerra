# Gimerra reliability checks

Use [CI.md](CI.md) and [RELEASE.md](RELEASE.md) as the release gate, and [STORAGE_AND_RECOVERY.md](STORAGE_AND_RECOVERY.md) for the data model and recovery contract. These checks use synthetic data, not a user's collection. Physical devices and actual cloud-provider synchronization are separate manual tests.

## Automated coverage

`npm run verify:ci` includes the existing unit, JSON safety, anti-slop, pinned Erra tokens, production build, and all browser suites, plus `check:release`, `test:file-portability` and `test:numeric-integrity`. CI keeps the same pinned workflow, PR verification, trusted-main-only deploy of the verified artifact, and separate owner-managed merge protection.

- **Cross-device handoff (simulated):** `/gimerra/` in independent Chromium contexts has separate IndexedDB/storage. A real Chromium OPFS `FileSystemFileHandle` supplies native reads/writes; only picker responses are scripted. Download verified JSON in one context, copy the exact bytes to a fresh context, reopen on a different-size/dark-mode viewport, then save and download an edited version. Stable IDs, revisions, Unicode, numeric precision, settings and vocabularies remain portable. A pending AI export is browser-profile metadata, not part of the library file; another profile starts a new export and rejects the old response.
- **Stale file safety:** once newer bytes are present on the stale context's native file, its edit fails closed and keeps newer bytes intact. This also works for different bytes at the same revision. Explicit recovery download contains the proposed candidate. Unsupported-picker mode allows recovery download but no editing or false saved status; a supported explicit save-as uses a separate empty file and preserves original and recovery bytes. Existing injected failures, permission loss, same-browser multi-tab journal conflicts, native inline saves, and AI resume/restart remain covered.
- **Responsive/UX:** original, comfort, inline, adoption, border and welcome suites cover 320/390/768/960/1024/1200/1440px as applicable, light and dark, English/Indonesia, welcome and reconnect gates, keyboard focus, dialogs, no page overflow/clipped labels, single presentation per entry, privacy and price-draft breakpoint handoff. Chromium’s actual `Page.setFontSizes` renderer setting (20px default, not author CSS or mocked media queries) checks 1100px and the real 1279↔1280px breakpoint, ordinary keyboard focus, price draft, pending save and exact one-revision commit. A 12px renderer default exercises the converse pixel/rem mismatch at 900px and the actual 767↔768px boundary. Resize checks synchronize on the requested rendered table/card and the actual focused draft input after media-query/React updates; a viewport command alone does not prove that the responsive remount has finished. The tests never focus the replacement editor for the app and still verify exact unchanged file bytes during the handoff. The welcome suite additionally measures 320×480 and normal desktop/mobile light/dark screens, actual 20px default-font `60rem` boundary, coarse pointer, keyboard/localization, unsupported picker, malformed input and exact dirty-recovery save-as. The legacy migration suite seeds genuine historical formats and verifies raw recovery and sibling isolation.
- **Limits:** OPFS is an actual browser file-stream implementation, not an OS picker or the user's local/cloud folder. Separate contexts emulate separate device journals; the test copies bytes explicitly, not through Google Drive/OneDrive/iCloud. It demonstrates detection of bytes already visible locally, not a distributed lock or safe concurrent/offline edits. No native OS picker, physical Windows/macOS/Android/iOS devices, actual Safari/Edge, storage-provider synchronization or screen reader was exercised. Actual Firefox and WebKit engine runs are described below; those are not tests of physical devices or native OS choosers. Unsupported-picker simulation is not a compatibility claim for every mobile browser.

## Maturity pass: exact-data fixes and engine checks (30 December 2026)

The production entry point `/gimerra/` exposed these defects with synthetic data on the previous behavior: the full game editor silently changed `-50` to `50`, `abc` to `0`, `1e4` to `14`, and `12,345` to `12.34` (IDR); a raw imported integer `9007199254740993` became `9007199254740992` on an unrelated edit; certain huge cent values passed a floating-point cent check but changed the requested decimal; a safe terminal revision could advance to an unsafe one and appear saved. Overview's Software quick status directly cleared an existing rating, priority, experience and categories. The new required `test:numeric-integrity` uses native Chromium OPFS bytes plus recovery revisions to prove no mutation on invalid input/import/cancel, unchanged or change-and-revert full-form Save (ordinary and last writable revision; exact original bytes, recovery records and pending AI ticket), exact valid decimal edits and preservation of untouched imported precision, explicit Software review, the last safe ordinary and AI revisions, disabled mutation controls, exact backup and safe reopen at the terminal revision. The stricter JSON scanner checks **all original numeric tokens**, including unknown nested metadata, before accepting them; finite mathematically equivalent decimal spelling remains valid (e.g. harmless exponents and trailing zeros). Legacy decimal strings must also round-trip exactly. Rejected original files/raw recovery are not silently normalized or rewritten. Schema and AI contract versions are unchanged.

Optional production cross-engine gate (same locked Node/npm/Playwright as CI; install the requested engines and OS libraries on the local test machine):

```sh
npm ci
npx --no-install playwright-core install --with-deps chromium firefox webkit
npm run build
npm run test:cross-engine
# Optional subset, but report which engines actually ran:
GIMERRA_ENGINES=firefox,webkit npm run test:cross-engine
```

On Linux x64 with the pinned Playwright 1.66.1:

| Actual engine | Native capability probe | Verified application behavior |
| --- | --- | --- |
| Chromium headless shell 161.0.8219.4 | Writable picker methods and native OPFS write/readback available | Production app; only picker responses scripted, native OPFS file streams; exact edit/backup/reopen/transfer/stale recovery and AI export identity. |
| Firefox 162.0.1 | No external writable picker methods; native OPFS stream available, but lacks `queryPermission` required for real file activation | Unmodified welcome correctly disables Open/Create; raw OPFS handle without permission interface rejects editing. For compatibility testing only, scripted picker/granted permission interface delegates to real OPFS streams. Exact file/backup/reopen/conflict/AI checks passed. |
| WebKit 27.2 | No external writable picker methods; native OPFS stream probe failed with `UnknownError` in this host | Unmodified welcome correctly disables Open/Create. Explicit synthetic file-handle boundary, real browser File/Blob/IndexedDB, downloads and UI; exact edit/transfer/conflict/recovery/AI/reopen checks passed; no native file-stream claim. |

All three actual engine runs check the 320×480 welcome and keyboard read-only demo, valid/invalid file state through the declared test boundary, responsive Library at 320/390/768/1024/1440, selected labels, real editor/settings, light/dark, exact verified revision and price, real backup download, reconnect after reload, same-browser AI ticket and distinct-profile rejection, and stale file recovery without overwrite. Actual WebKit dark screenshots reproduced gray platform bevels on form/filter native selects, and a tablet label-width measurement exposed a clipped sort field. Framed selectors now reserve clear text and arrow space with a neutral native-select shell and responsive grid; forced-colors retains the system arrow. Automated checks use actual DOM geometry, native select semantics and keyboard controls, with no page, CSP or unexpected outbound request errors. WebKit's screenshot helper may itself inject a stylesheet disallowed by the app's strict CSP; diagnostic screenshots are separate from the CSP-clean engine gate. No policy relaxation or error suppression. Engine results are not a claim that Firefox/Safari can edit a user's actual local file or that native OS picker, native Edge/Safari, physical hardware or a real cloud folder was tested.

## Actual prior-build upgrade

For a storage/schema or session change, run the actual old application and upgrade its same browser storage into the current production build. The default CI suite includes seeded migration checks; this additional test is deliberately optional because it needs a real historical artifact.

The 29 December 2026 reliability pass built the verified pre-file-only commit `3a1edff5d101ebf4d20356663ce85d4353f6a0dd` using that commit's lockfile. `test:upgrade` loaded its real editable example, added a synthetic game in the old UI, then served current production assets at the same origin/path. Current UI opened the recovery-only gate; prior raw working-copy bytes were unchanged, downloadable, saved to a separate native file through the current UI, and the edited title and sibling preferences survived. This does not test every historic release or browser cache shape.

From a clone with that known commit (see the Node/npm/Chromium setup in CI.md):

```sh
git worktree add --detach ../gimerra-pre-file-only 3a1edff5d101ebf4d20356663ce85d4353f6a0dd
(cd ../gimerra-pre-file-only && npm ci && npm run build)
npm run build
GIMERRA_PRE_FILE_ONLY_DIST="$(cd ../gimerra-pre-file-only/dist && pwd)" npm run test:upgrade
```

Keep the older artifact and current `dist` genuinely distinct. The script checks their HTML hashes, exercises the old UI rather than fabricating old storage, and fails if either step cannot complete. Supply another verified matching pre-file-only artifact if necessary. Never use current `dist` for both.

## Local performance diagnostics

```sh
npm run build
npm run benchmark:local
# Optional: GIMERRA_BENCHMARK_SIZES=100,500,1000 GIMERRA_BENCHMARK_TRIALS=3 npm run benchmark:local
```

The script prints platform/browser/build asset bytes, individual samples and median/min/max in milliseconds for welcome startup, native file open, full Library render, search-to-one-result, one verified edit and Insights. It asserts data integrity and no page overflow/errors, not elapsed-time thresholds. Use the exact matching toolchain/environment variable defined in CI.md. Do not treat localhost results as download latency or physical/cloud-disk performance.

### Observed before/after (29 December 2026 reliability pass, before subsequent welcome alignment)

Base `29f15eb39458f5373003d7714090ab578ed8b2bf` versus this pass. Linux x64, AMD EPYC 9V45 cloud host (9 logical CPUs available, about 10 GiB reported), Node 22.24.0/npm 10.9.9, official Chromium headless shell 161.0.8219.4, fresh browser context per trial in one browser process, 1440×900 light mode, local Vite preview with synthetic OPFS JSON and scripted picker. Three runs each; shared host load was not controlled. Times include automation and two animation frames after each visible UI operation. These are representative observations, not guaranteed speedups or a maximum supported library size.

| Games / fixture size | Welcome median ms before → after | File open | Full Library (range before → after) | Search | Verified edit | Insights | Mounted DOM elements |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 100 / 40,554 B | 170 → 134 | 127 → 126 | 298 (280–554) → 255 (163–261) | 101 → 87 | 344 → 329 | 77 → 78 | 12,208 → 5,868 |
| 500 / 199,201 B | 145 → 150 | 154 → 136 | 1,156 (1,120–1,792) → 709 (590–882) | 256 → 156 | 844 → 837 | 73 → 68 | 60,538 → 28,833 |
| 1,000 / 397,474 B | 142 → 138 | 148 → 142 | 1,787 (1,703–2,100) → 1,469 (1,432–1,537) | 489 → 322 | 861 → 854 | 68 → 69 | 120,944 → 57,536 |

The measurable defect was duplicate mounted desktop/table and mobile/card trees, each with native select options. The fix mounts exactly one responsive presentation and reduces DOM size by roughly half without changing the UI, data schema, write path or price-draft ownership. In these trials, search and Library rendering improved; open/save/other timings varied and do not justify weakening file verification. At 1,000 entries full render still takes noticeable time. Re-measure on real devices before considering pagination/virtualization or other broader changes; do not claim smooth interaction at the 50,000-entry validation cap.

The measured reliability-pass `dist/assets` totals (before welcome styling): JS 504,213 raw / 139,024 gzip bytes, CSS 51,644 raw / 9,814 gzip bytes, WOFF2 fonts 112,928 raw bytes (sums of matching assets, not all requested at startup). After the breakpoint/focus reliability correction, JS is 1,247 raw bytes above the measured base. A warm `npm run build` took 6.188 seconds wall time (Vite reported 1.78 seconds), with the existing minified JS chunk-size warning. Startup and compressed assets do not justify an unrelated chunking redesign from this run. Build measurements are local diagnostics; CI has no timing-based acceptance threshold.

## Manual Windows, macOS, mobile and cloud-folder checklist

Use a **new synthetic JSON file and distinct backup/recovery names**, never an actual collection during failure or conflict tests. Record date, OS/browser/version, device, optional cloud provider, actual results and known limitations. Keep two backups. Do not select an occupied file for Create New or Save Recovery.

| Environment | What to verify |
| --- | --- |
| Windows desktop Chrome/Edge | Native Create/Open dialogs and permission, save edited game/status/rating/store/price after `Saved to file`, close/restart/refresh and reconnect the same file, backup download, keyboard and pointer/scroll behavior. Also resize with a changed browser default font (e.g. 20px), not only author text or browser zoom. |
| macOS desktop supporting direct file access | Open exact latest transferred bytes, same IDs/values/currency, verified edit/download/close, transfer back. Test native permission revocation/reconnect. If the browser lacks direct file access, verify the fallback instead. |
| Android and iPhone/iPad (actual browser capabilities) | Welcome, 320–390px responsive cards, light/dark, touch/keyboard, full dropdown labels, dialog/inline price controls. If writable picker exists, verify native linked file and actual bytes; otherwise verify Open/Create/Save Recovery disabled, read-only demo available when safe, and recovery download only when a retained copy exists. No browser-only editing or misleading saved label. |
| Other engines/private mode | Check supported versus unsupported capability, permission/storage failure handling, keyboard/screen-reader focus and no accidental data mutation. Do not assume a browser supports editing from its name alone. |

Sequential handoff:

1. On the first supported device, create a new file in a test folder, add/modify a game and wait for **Saved to file**. Close/switch or close the app. Download a separate backup if desired; a download alone does not update the linked file.
2. Transfer the actual latest JSON or wait for the cloud provider to finish syncing both devices. Compare file bytes/hash where possible (`Get-FileHash -Algorithm SHA256` on Windows PowerShell, `shasum -a 256` on macOS). Inspect dataset ID/revision and a known edited value. Reopen that exact latest file on the other supported device; verify every sampled value, precision, currency and category before editing.
3. Make another edit on the second device, wait for **Saved to file**, close it and transfer/sync back. Only then reopen on the first device. Prefer **Open existing file** for the current file instead of restoring an older recovery copy. After refresh, normal welcome asks you to Open existing file. Only genuine unsaved/legacy data triggers the separate export-only rescue screen.
4. In throwaway test files only, leave a stale session open and make a newer change from an independent profile/device. Ensure the newer bytes are visibly present in the stale session's local file before attempting a stale edit. Verify conflict, no false saved status and intact newer file. Download the proposed recovery and save it to a different empty file if needed, then reconnect the current source. Do not use overwrite to resolve the test blindly.
5. For AI Sync, start an export, close/reopen the dialog and browser on the same unchanged profile/file, and verify the export ID resumes. On a different profile, start a fresh export; do not apply an old device's response. Test with synthetic data only and never send protected price/store details with the minimized prompt.

If two devices write before one sees the other update, their files may diverge. No browser-file app can guarantee synchronization or an external provider's distributed lock; wait for sync and use one writer at a time. Keep conflict/recovery copies separately and never clear browser storage as a first troubleshooting step.

## Accessibility and first-file workflow

`npm run verify:a11y` is an additive required native Playwright gate against the production `/gimerra/` entry. It keeps the existing full file, AI, privacy, responsive and upgrade regressions intact. Checks use synthetic data and real browser keyboard/DOM behavior, including the first skip link (no URL hash), connected-file/main focus and disclosure Tab/Escape/action return and outside Tab departure without later Escape stealing focus, Indonesian document language with isolated demo restoration, tabpanel/roving keyboard relationships, modal focus trap, prompt keyboard scrolling, actual short-screen dock intersection, visible price names and masked accessibility snapshot, persistent truthful save status and distinct mobile icons, and safe first Create/reconnect/invalid/failed-write recovery. It checks 320×480, 390×844, 720×450 (200%-equivalent viewport, not a physical browser zoom claim), 1024 and 1440. Native OS pickers are scripted and all data is synthetic; actual screen readers and physical devices remain manual release checks.

For a separate optional automated WCAG/axe audit, obtain the official **axe-core 4.14.1** QA file outside the repository (MPL-2.0; no app or lockfile dependency). The test verifies SHA256 `29348999450cdf2849a8e70b7912fc2da85a849da39c0d0d5394f51d4a9ed95c` before loading it through Playwright only. CI needs no axe installation or network download.

```sh
# Separate temporary QA tool, not an npm dependency in this project:
qa_dir="$(mktemp -d)"
(cd "$qa_dir" && npm pack axe-core@4.14.1 --ignore-scripts && tar -xzf axe-core-4.14.1.tgz)
AXE_CORE_PATH="$qa_dir/package/axe.min.js" npm run verify:a11y
```

The documented scan tests WCAG 2.0/2.1 A/AA, 2.2 AA and best-practice rules without blanket exclusions. Baseline production defects were reproduced before patching: Library price accessible names omitted visible amounts, demo language switch omitted its visible ID/EN text, vocabulary count contrast was only 2.71:1 light/3.65:1 dark, the mobile Library skipped a heading level, and the AI prompt's scroll region was inaccessible by keyboard. Actual keyboard tests also found no skip action, English document language on Indonesian content, focus returning to body after Open/download/vocabulary, and nonoperational tab arrow keys. These are addressed by shared native UI primitives and exact targeted assertions. Any `incomplete` automated rule nodes (e.g. contrast where popovers/modal overlays obscure underlying elements) are printed for manual review, not silently treated as passed or proof of full WCAG conformance. The app's production CSP remains unchanged; no physical screen-reader certification is implied.

Observed 30 December 2026: pinned Chromium headless shell 161.0.8219.4, Node 22.24.0/npm 10.9.9, axe-core 4.14.1: **67 rendered state scans, 0 reported violations**, with 111–112 incomplete color-contrast node occurrences across 27–28 scan/rule entries on two production runs (commonly overlapping modal/popover/dock/temporary toast content; the last run reported 112). The earlier separate native assertions passed all 9 workflow groups; final gating additionally samples normal-motion selection contrast. As a sampled manual contrast check, the settings currency explanation text/background measured 5.39:1 light and 6.27:1 dark; actual settings actions fit the 320×480 view and the last action remains reachable at 720×450 in Indonesian. Other incomplete nodes remain flagged for manual review. This is not a WCAG conformance certification.

Normal-motion red evidence: sampling rendered Chromium animation frames during actual selection showed navigation contrast as low as 1.22:1 in light mode/1.35:1 in dark mode, despite compliant settled colors. Language and shared segmented tabs, filter, category and Insights switch selection likewise showed 1.15–1.56:1 mid-crossfade. Active fill/ink now switch together without changing geometry; other hover/transform motion stays. The required native gate samples actual frames at 390/1440 and both themes, requiring ≥4.5:1 throughout those text-state transitions with both normal and reduced motion. The existing reduced-motion CSS already eliminates transitions, so no additional global motion rule was needed.

### Portable hosting and three-action welcome
`npm run test:portable-welcome` serves the identical production directory at `/` and `/gimerra/` without SPA fallback, checks local assets/CSP/no PWA registrations, 320/1440px light/dark, native OPFS file readback and exact journal preservation through reload, demo and Close/Switch. Scripted picker boundaries do not verify OS dialogs, physical devices or cloud synchronization. Changing domain is an origin migration, not a path change; transfer the latest JSON before switching origins.

For an immediate previous-main welcome upgrade, build that exact commit in a separate worktree and run `GIMERRA_PREVIOUS_DIST=/absolute/old/dist npm run test:welcome-upgrade`. The earlier application produces both clean AI-ticket and failed-write journals. The candidate must preserve bytes through upgrade, acknowledged Back/demo, rejected old-file replacement and verified new-file rescue followed by explicit Open. This complements the older pre-file-only migration test.
