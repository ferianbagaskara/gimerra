# AGENTS.md — Gimerra Workspace Rules

## Project Stack
- **Framework:** Vite + React 19 + TypeScript (strict) + Tailwind CSS v4 (`@tailwindcss/vite`, CSS-first `@theme` in `src/styles/index.css`).
- **Icons & Fonts:** `lucide-react`, `@fontsource/plus-jakarta-sans`.
- **Architecture:** 100% client-side, local-first JSON (`gimerra-data.json`) with app-scoped IndexedDB working copies (`gimerra-working-copy`). Zero backend, zero external API calls, zero telemetry.
- **Core Symbols:** `GimerraDataFile`, `GimerraVocabularies`, `AiSyncMetadata`, `useGimerraStore` (`src/hooks/useGimerraStore.ts`).

## Always-On Invariants
1. **Default Currency:** `IDR` (`Rp`), display-only formatting. Never convert or mutate `boughtPrice` numbers when switching currency.
2. **Read-Only AI Sync Protection:** AI Sync uses a minimized, required versioned `aiSync` contract (`contractVersion`, `datasetId`, `baseRevision`, `exportId`, `sessionId`, `exportedAt`), omits `boughtPrice`/`gameStore`/`addedAt`/`updatedAt`/`settings`/`vocabularies.stores`, rejects duplicate/dangerous keys, duplicate IDs, and stale revisions/sessions, resumes only one app-owned minimal pending ticket matching SHA-256 of the entire validated document, and atomically checks/consumes that ticket with the working-copy CAS before verified apply and exact linked-file readback; await matching recovery metadata before success. Revalidate every still-blank field and novel tag approval at apply time; AI Sync may ONLY fill blank `playPriority`, `gameplayExperience`, and `category` fields. Never allow re-import to overwrite `id`, `name`, `backlogStatus`, `myRating`, `boughtPrice`, `gameStore`, `addedAt`, `updatedAt`, or delete/invent games.
3. **`N/A — Software` Auto-Sync:** Setting `backlogStatus = "N/A — Software"` forces `myRating = "N/A — Software"` and `playPriority = "N/A — Software"`.
4. **File-only Editing & Recovery:** Editable sessions require a native writable JSON file; no browser-only create/import/edit/resume or editable sample. Unsupported browsers are demo/recovery-only. Normal welcome/reload/Close-Switch has exactly Open existing file, Create new file and Try demo. Only genuine unsaved/legacy data gets the separate nonediting rescue screen. Pause mutations on pending/failed/conflicted writes. Preserve raw recovery, previous snapshots and legacy originals. Downloads never clear unsaved status or imply file sync. See `docs/STORAGE_AND_RECOVERY.md` for recovery and multi-device rules.
5. **Hardened Storage & Direct-File Saving:** Working copies live in `gimerra-working-copy` IndexedDB with strict transactional CAS versioning (`writeWorkingCopyAtomic`, `updateWorkingCopyMetaAtomic`, `clearWorkingCopyAtomic` — never blind `null` overwrites), verbatim `rawText` preserved in `previous`, ephemeral Close/Switch gate (zero IDB writes on keep-recovery/exact same-file explicit reopen), open timeout + `onversionchange` safety, and verified-backup migration from `localStorage` (`gimerra:draft*` and legacy `gimme:draft*`). Never auto-delete originals or clear sibling-app storage. Direct-file writes check `Blob.size` before reading, decode UTF-8 strictly, use `createWritable({ keepExistingData: false })`, fail closed on baseline reread errors, check exact raw bytes (or empty target for Create New) before/during staged write, and verify disk bytes after `close()`. Each edit is persisted durably in IDB before scheduling disk writes, and delayed disk completions never overwrite newer revisions.
6. **Anti-Slop Enforcement:** Follow `DESIGN.md` and run `npm run check:slop` before finishing any UI change.
7. **Portable production & strict CSP:** Keep Vite base `./`, relative local assets, no PWA/service worker/offline cache. Verify identical dist at root and `/gimerra/` using `test:portable-welcome`; domain/DNS changes are separate. Zero inline `<script>` tags and zero inline `style` attributes. Use `public/boot-guard.js`, `public/boot-fallback.css`, native `<meter>`, SVG `<rect>`, and CSS dialog scroll lock (`body:has([data-gimerra-dialog="true"])`).
8. **Read-only Demo & Comfort:** Preview uses independent sample state and the same read-only views, never opens or mutates real working copies or pending AI exports. Preserve the live unload guard in a same-tab preview; no live hook on a refreshed demo. Reject entry until file/AI/storage operations and unresolved recovery settle. Provide no editable browser-only sample or import fallback. Optional disclosure keeps user values and active filter summary; exact current verified durability decides truthful file labels.

9. **Exact Numeric Integrity:** Validate editable price decimal values before committing; never strip invalid signs/text/extra decimals into another amount or round an untouched imported price. Admission checks original JSON numeric tokens before reserialization. Compare normalized persisted game details before advancing a revision; unchanged full-editor Save must preserve exact file bytes and all recovery/AI state. Do not advance a terminal or invalid safe-integer revision; keep backup access and protect both ordinary and AI write paths.

For Library quick edits, follow `DESIGN.md` → **Library quick edits**. Patch only the selected field through `updateGame`; retain the shared verified file pipeline and Software conversion review.

Use the pinned, unmodified Erra CSS and adoption rules in `DESIGN.md` for shared visual changes; edit app aliases, not generated tokens. Reuse `AccessibilityPrimitives`/`EmptyLibraryState` for the actual native UI patterns. Keep visible labels in accessible names, preserve file/price privacy, use real tab keyboard relationships and keep file actions native disclosures.

## Verification Scripts
- `npm run typecheck` — Checks `tsconfig.app.json` and `tsconfig.node.json` directly (never references-only root config).
- `npm run lint` — Runs ESLint flat config (`eslint.config.js`).
- `npm test` — Runs Vitest unit tests (including currency/inline-price validation, diff engine, and reliability).
- `npm run check:json` — Validates `example-gimerra-data.json` (including duplicate keys & IDs).
- `npm run check:erra` — Offline pinned Erra CSS byte/provenance/import verification.
- `npm run test:erra-welcome` — Rendered shared welcome layout and real file/demo/recovery checks; follow the welcome contract in `DESIGN.md`.
- `npm run test:erra-borders` — Rendered role-boundary and pointer/keyboard-focus regression across the real screens.
- `npm run test:erra` — Production token, theme/bootstrap, responsive, and selected-value readability measurements (included in `test:browser`).
- `npm run check:slop` — Scans `src/` for banned visual patterns.
- `npm run build` — Builds production bundle with strict CSP `<meta>` injection.
- `npm run test:browser` — Runs all Playwright Chromium regression suites against the production bundle (original, AI resume, usability, file-only, inline Library, Erra adoption/borders/welcome, file portability, numeric integrity).
- `npm run test:numeric-integrity` — Focused actual Chromium native-file decimal and terminal revision regression.
- `npm run test:cross-engine` — Optional matching Chromium/Firefox/WebKit engine checks, with documented actual file capability and physical-device limits.
- `npm run verify:a11y` — Native production keyboard/focus, disclosure/tab semantics, status, privacy, mobile and first-file/recovery regression; optional separate pinned external axe QA (see `docs/RELIABILITY.md`).
- `npm run verify:ci` — The single required local and hosted release-quality gate. Includes `npm run check:release`, which verifies stable SemVer and package/lock/changelog consistency without bumping versions.
- Storage, compatibility or performance changes: follow `docs/RELIABILITY.md` for cross-profile portability, genuine prior-build checks, manual devices and nonblocking benchmarks.
- PR/release work: follow `docs/RELEASE.md`, record Unreleased changes, and keep named releases/version bumps separate from normal main deployment.
- `npm run test:library-inline` — Focused Library quick-edit file-byte, invalid-input, recovery, privacy, keyboard, mobile, and demo checks (also in `test:browser`).
- `npm run test:ux` — Runs focused comfort and isolated-demo checks against the production bundle.

Offline gates: `scripts/checks/`; browser suites/helpers: `scripts/browser/`; optional benchmarks: `scripts/bench/`. Run npm commands from the repository root.

## Antigravity Skills Map (`.agents/skills/`)
- `gimerra-orchestrator` — Multi-file feature planning, phase gating, and parallel subagent file-ownership locks.
- `ui-unslop` — Soft Modern Consumer UI/UX anti-slop rubric + `scripts/checks/check-slop.mjs`.
- `gimerra-local-json` — IndexedDB working copy CAS, File System Access API hardened auto-save, IDR currency display, and Eye privacy mask.
- `gimerra-llm-sync` — Strict versioned BYO-LLM prompt builder, diff/validation engine + `scripts/checks/validate-gimerra-json.mjs`.
- `gimerra-i18n` — `English` & `Indonesia` UI localization while keeping JSON enums canonical.
- `gimerra-verify` — Final Definition-of-Done checklist (typecheck, lint, unit tests, slop check, JSON check, build, browser regressions).
