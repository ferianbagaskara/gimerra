---
name: gimerra-local-json
description: Governs local-first JSON persistence, IndexedDB working copies, File System Access API hardened auto-saving, IDR default display-only currency formatting, and the Eye hide-price privacy toggle in Gimerra.
---

# Gimerra Local JSON & Privacy

## Persistence Rules
- Only editable mode: Browser File System Access API (`showOpenFilePicker` / `showSaveFilePicker`) with durable-IDB-first edits, serialized latest-wins writes (`DiskSaveCoordinator` with session token guards), `createWritable({ keepExistingData: false })`, strict UTF-8 decoding, pre-read `Blob.size` check, permission checks, fail-closed pre-write and pre-close exact raw baseline verification, post-write disk byte verification, and Create New empty-target verification through commit (never `forceOverwrite`).
- Save pill states (5 distinct states):
  - `saved` (`Saved to file`, `bg-tier-a`)
  - `local-draft` (`Recovery copy`, read-only until reconnected, `bg-tier-b`)
  - `saving` (`Saving...`, `bg-tier-s`)
  - `unsaved` (`Unsaved changes`, `bg-tier-d`)
  - `conflict` (`File conflict`, `bg-coral`)
- File presentation checks exact current durable dataset/revision, actual linked handle, and save status. Do not imply a file backup was made for a browser copy; show `Temporary copy` and explicit backup guidance for unverified memory-only data. Recovered detached dirty copies retain their warning.
- Working copy store: App-scoped IndexedDB (`gimerra-working-copy`, object store `records`) with `active`, `previous` (with verbatim `rawText`), `recovery`, and `legacy-migration-backup` keys, plus minimal `ai-sync-pending` metadata (no duplicate document/prompt/response) using strict numeric compare-and-swap (CAS) versioning (`writeWorkingCopyAtomic`, `updateWorkingCopyMetaAtomic`, `clearWorkingCopyAtomic` — never blind `null` overwrites), open timeout + `onversionchange` safety, and readback verification.
- Ephemeral switch gate: Closing/switching with Keep recovery & switch is UI-only and never mutates IndexedDB, `revision`, or save status; exact same-content explicit native reopen never triggers a file write. Normal welcome has three actions; genuine unsaved/legacy rescue is separate, with verified save-as returning to welcome instead of auto-editing. Data-changing working-copy writes/clear invalidate the pending AI export in the same transaction; exact same-content reopen preserves it; guarded AI apply consumes its confirmed ticket atomically with the new revision. Explicit replacement/discard uses CAS and fails closed when stale.
- Legacy migration: One-time verified-backup migration from `localStorage` (`gimerra:draft*` and legacy `gimme:draft*`). Stops immediately if backup write/verify fails, degrades cleanly if the completion marker write fails, and never auto-deletes original keys or clears sibling-app storage.
- Preference keys (all prefixed `gimerra:`): `gimerra:theme`, `gimerra:lang`, `gimerra:hidePrices`, `gimerra:activeTab` (clean base URL resume on refresh), `gimerra:recoveryBackup`.
- Asset recovery retries at most once via `sessionStorage` (`gimerra:assetReloadAttempted`) and only auto-reloads when pending changes are durably recoverable.
- Never transmit user library data to any server.

- Recovery-only upgrade: keep original bytes and legacy keys, offer exact Download recovery JSON and save-as to new empty file with readback. A download must not clear dirty state. Mutation and AI apply guards enforce writable file/current recovery ownership even when UI actions are stale. A failed file write never falls back to editable browser storage.
- Conflict confirmation authorizes only the displayed external bytes, not a later changed file. Retry verifies IDB ownership before any disk write. “Saved to file” and AI-applied notices require exact disk readback plus matching metadata CAS.
- Document the absence of automatic device sync; the JSON file must be transferred or synced separately.

## Currency Rules (`IDR` Default)
- Default `settings.currency` is `"IDR"`.
- Supported display options: `IDR (Rp)`, `USD ($)`, `JPY (¥)`, `EUR (€)`, `GBP (£)`.
- Changing currency ONLY updates the display symbol and locale formatting; `boughtPrice` numeric values in JSON remain untouched.

## Eye Privacy Mask
- Clicking the header Eye icon toggles `hidePrices: boolean` (`aria-pressed`, persisted in `localStorage`).
- When `true`, mask all monetary values across Overview KPIs, Library rows, Insights spend totals/charts, and AI Sync price diffs as `••••••` while preserving layout width via `tabular-nums-clean`.

## Read-only demo
- Use the same views with sample data only and no mutation handlers. The app-scoped session marker contains no document data. Same-tab entry preserves the live hook and unload guard; a fresh preview boot does not mount the live hook. Block if a file operation, save, AI activity, recovery or unverified current draft is outstanding. Never write a working copy, file handle, pending AI ticket or live display preference from preview. There is no editable example or browser-only import/create/resume fallback.
