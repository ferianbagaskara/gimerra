# Storage, Recovery & Reliability

This document covers Gimerra's client-side persistence, IndexedDB working copies, hardened direct-file saving, schema validation, production CSP, and developer verification scripts.


## File-only editing

- Only native **Create new file** and **Open existing file** enter editing. Opening requests read/write permission; inability to verify permission fails closed. Unsupported browsers can use the read-only demo and recovery download, not browser-only editing.
- Refresh/restart and Close/Switch show exactly Open existing file, Create new file and Try demo for clean file users. Clean saved journals stay intact but do not add recovery or Continue actions. A dirty or legacy browser-only draft opens a separate nonediting protection screen; export it to a verified new file or explicitly confirm discard before starting another library. The app never guesses which differing copy is newer.
- **Download recovery JSON** exports the captured raw source, without restamping dates or clearing unsaved state. **Save recovery to new file** uses the captured valid raw bytes, requires an empty target through commit and exact post-write readback. After verified save-as, return to welcome and explicitly Open existing file; never auto-enter editing from rescue. Invalid/future-version sources retain raw export; no silent migration write.
- IndexedDB remains a safety journal, not a second editable storage mode. Its `active`, `previous`, `recovery`, and legacy records remain preserved. A download request does not prove a file was saved and never authorizes clearing recovery.
- Mutations pause during saves, on write failure, permission loss, or cross-tab ownership conflict. A failed AI write retains approved changes as unsaved recovery, with no success toast. Retry checks recovery ownership before writing. Confirmed overwrite compares the exact external bytes shown in the conflict; a further external change causes another conflict.
- JSON files are not automatically synchronized by Gimerra. Use a cloud-synced folder and wait for sync, or transfer the latest JSON. Avoid simultaneous editing on multiple devices. Browser file APIs cannot make an external cloud service finish syncing or provide a cross-device lock. A stale write is rejected when changed bytes are already visible locally, even at the same JSON revision. Concurrent/offline writes before a sync provider exposes those bytes can still diverge. See [RELIABILITY.md](RELIABILITY.md) for the sequential device handoff and recovery checklist.

## App-Scoped IndexedDB & Browser Keys

Gimerra keeps its working copies in a dedicated, app-scoped IndexedDB database (`gimerra-working-copy`, object store `records`) with recovery record keys:
- `active` — current validated working copy with monotonically increasing CAS `version`, `data` (`GimerraDataFile`), verbatim `rawText`, and `meta` (`DraftMeta`).
- `previous` — immediately preceding working copy snapshot (including verbatim `rawText`) captured atomically inside the same `readwrite` transaction.
- `retired-recovery` — last explicitly retired preserved source, archived before exact-document retirement. Retirement never deletes `previous` or a newer active/ticket; a matching corrupt active can be retired in the same transaction.
- `recovery` — verbatim copy of any corrupted, invalid-schema, or unsupported-version JSON document.
- `legacy-migration-backup` — verbatim pre-migration backup of any legacy `localStorage` draft (`gimerra:draftData` or `gimme:draftData`) plus `migratedAt` completion marker.

Gimerra-scoped `localStorage` preference keys (all strictly prefixed with `gimerra:`):
- `gimerra:theme` — validated theme (`light` or `dark`)
- `gimerra:lang` — UI language (`en` or `id`)
- `gimerra:hidePrices` — price privacy mask state
- `gimerra:activeTab` — last selected tab (`overview`, `library`, or `insights`) restored cleanly on refresh without URL hash/query pollution
- `gimerra:recoveryBackup` — mirror of preserved recovery JSON for pre-mount fallback download
- Legacy `gimerra:draft*` and `gimme:draft*` keys are read during one-time migration only and are **never auto-deleted**.

Gimerra-scoped `sessionStorage` flag:
- `gimerra:assetReloadAttempted` — prevents repeated automatic reload loops on deployment asset failures.

Cleanup and recovery never call `localStorage.clear()` and never touch sibling apps hosted on the same origin.

## Verified-Backup Legacy Migration

When no `active` IndexedDB record exists and a legacy `localStorage` draft (`gimerra:draftData` or `gimme:draftData`) is found:
1. Gimerra writes the verbatim raw string and metadata to `legacy-migration-backup` in IndexedDB and reads it back in a fresh `readonly` transaction.
2. **If backup write or verification fails, migration stops immediately** without altering or deleting original data.
3. Gimerra validates and migrates the JSON safely (preserving corrupted or future-version documents in `recovery` instead of discarding them).
4. Gimerra atomically writes the validated working copy to `active` with post-write readback verification, then records `migratedAt` on `legacy-migration-backup`.
5. Original `localStorage` keys remain intact.

## Atomic Compare-and-Swap (CAS) & Ephemeral Close/Switch

- Every IndexedDB working-copy mutation requires an explicit numeric `expectedVersion` (no blind `null` overwrites):
  - `writeWorkingCopyAtomic` rejects stale versions inside a single `readwrite` transaction, archives the existing record (with verbatim `rawText`) to `previous`, and verifies readback.
  - `updateWorkingCopyMetaAtomic` verifies `version`, `datasetId`, and `revision` before updating only disk metadata, preventing delayed older disk-save completions from rolling back newer revisions.
  - `clearWorkingCopyAtomic` verifies `expectedVersion` and archives the existing record to `previous` before deleting `active`; stale tabs fail closed.
- Closing/switching with **Keep recovery & switch** is ephemeral UI state (`isSwitchGateOpen`): opening, canceling, or explicitly reopening the exact same saved file does **not** mutate IndexedDB, `revision`, or save status. Older records retain their data. Only actual unsaved/legacy copies require the separate rescue screen on boot.
- `openDatabase` attaches `db.onversionchange` to close cleanly during upgrades and enforces a timeout guard so blocked upgrades surface recoverable UI instead of hanging.
- Failed migration completion marker writes degrade cleanly with a warning instead of throwing or deleting originals.

## Hardened Direct-File Saving

When linked to a disk file via the File System Access API:
- **Durable-first edit pipeline:** Every edit is persisted and readback-verified in IndexedDB before scheduling a disk write. `DiskSaveCoordinator` strictly serializes writes across sessions and tags completions with `sessionToken`; `onSaved` ignores superseded sessions/datasets/revisions and updates only matching metadata via `updateWorkingCopyMetaAtomic`.
- **Safe reload guard:** `canSafeReload()` blocks auto-reload while any IDB write is pending or while the durable `datasetId`/`revision` lags behind live in-memory state.
- **Activation recheck:** After the awaited journal activation/no-op, recheck exact file bytes, read/write permission and journal ownership before showing an editable session; otherwise detach into the recovery gate.
- **Ownership checks:** Every scheduled/AI/manual disk write verifies matching session, exact current data and journal version before staging and before close; stale ownership aborts the stream. The file API and browser journal are not one cross-device transaction, so do not claim a cloud lock.
- **Permission checks:** Checks `readwrite` permission before every write; reports **Unsaved changes** truthfully when denied or prompted.
- **Exclusive staged write:** Calls `createWritable({ keepExistingData: false })` and aborts on any error or mismatch.
- **Fail-closed pre-write baseline check:** Checks `Blob.size` before reading, decodes UTF-8 strictly (`TextDecoder('utf-8', { fatal: true })`), and compares exact raw text against `expectedSnapshot.rawText`. Any reread error aborts the save.
- **Mid-write (pre-close) verification:** Re-verifies exact raw baseline immediately before `writable.close()`; aborts the staged stream on mismatch or read failure.
- **Post-write byte verification:** Immediately rereads the saved file after `close()` (strict UTF-8) and asserts exact equality with the serialized JSON before reporting **Saved to file**.
- **Safe Create New File:** Uses `requireEmptyBaseline: true` (never `forceOverwrite: true`) to verify an empty target at both `pre-write` and `pre-close`, plus post-write readback verification.
- **Serialized latest-wins queue:** `DiskSaveCoordinator` guarantees max concurrency of 1.

## Schema Validation & Strict JSON Parsing

- Enforces a **10 MiB** UTF-8 size limit (`src/lib/storage/jsonSafety.ts`), checking `Blob.size` **before** reading bytes into memory.
- Decodes UTF-8 strictly with `TextDecoder('utf-8', { fatal: true })` to reject malformed byte sequences.
- Rejects duplicate JSON object keys and dangerous prototype-pollution keys (`__proto__`, `constructor`, `prototype`, including unicode-escaped variants) at any nesting depth.
- Checks original JSON number tokens against the decimal value of their finite stored Number; rejects rounding, overflow and underflow before an editable session. Mathematically equivalent exponents/trailing zeros are allowed. Legacy decimal price strings use the same value check. An explicit price edit accepts only valid non-negative amounts with up to two decimals that can round-trip exactly; unchanged higher-precision imported amounts are preserved. Invalid nonempty input remains available for correction, never silently converted to zero.
- An unchanged full game editor Save leaves the current document, exact original file bytes, recovery records and active AI ticket untouched. Compare normalized persisted details before stamping `updatedAt` or advancing the revision; untouched imported spelling/precision is not a change.
- Revisions are non-negative safe integers. The last safe revision may be saved once; at the limit, all mutations (including AI fills/currency/vocabulary) are blocked, and the file remains viewable and downloadable without incrementing or restamping it.
- Rejects duplicate `game.id` values and invalid canonical v1 field values (`backlogStatus`, `myRating`, `playPriority`, negative/non-finite `boughtPrice`, unknown `settings.currency`, malformed `category`/`vocabularies`, >50,000 games).
- Explicitly supported legacy migrations (e.g., `S — Must Play`..`D — Optional`, unversioned/v0 docs, em-dash variants) are preserved verbatim in `recovery` **before** migrating. (AI Sync accepts only `P1`–`P5`.)

## Production CSP & Startup Recovery

- Production builds inject a strict `<meta http-equiv="Content-Security-Policy">` (`default-src 'none'; script-src 'self'; style-src 'self'; font-src 'self'; img-src 'self'; connect-src 'none'; base-uri 'none'; form-action 'none';`) and set `build.assetsInlineLimit: 0`.
- Zero inline `<script>` tags or inline `style` attributes exist in production output (`public/boot-guard.js`, `public/boot-fallback.css`, native `<meter>`, SVG `<rect>`, and CSS dialog scroll lock).
- `public/boot-guard.js` and `ErrorBoundary.tsx` both support exporting saved drafts from IndexedDB (`gimerra-working-copy`) and Gimerra-only resets.

## Verification Scripts

```bash
npm run verify:ci
# Optional, with all requested matching browser engines installed:
npm run test:cross-engine
```

Offline checks live in `scripts/checks/`, production browser suites and helpers in `scripts/browser/`, and optional benchmarks in `scripts/bench/`. Existing npm script names are unchanged. `check:json` shares the app’s bounded raw JSON scanner (including strict UTF-8, duplicate/dangerous keys and lossy decimals).

## Resumable AI Sync
The app-owned `gimerra-working-copy` IndexedDB records store holds at most one separate `ai-sync-pending` record (metadata version, original contract/dataset/revision/export/session ID/exportedAt, SHA-256 of the complete validated canonical document). It is not included in backup JSON and contains no titles, prices, prompt, response, approved fills or duplicate library. Start/Resume and explicit regeneration compare the active document and ticket in one transaction. Content-changing writes clear the ticket; identical reopen and disk-status metadata updates do not. Apply checks the ticket and exact active source inside the same working-copy CAS transaction, increments the document revision, consumes the matching ticket and retains the prior raw working copy. After verified recovery commit, apply awaits exact linked-file write/readback and the matching metadata CAS before showing an applied notice; if a transaction committed but readback was superseded/unavailable, pause editing and explicitly reconnect the file. Temporary exports cannot apply without verified ticket storage. Legacy exports that were never recorded cannot be reconstructed; start a new export. A pending AI-Sync export can resume in the same browser profile with its exact unchanged dataset; it is not a transferable library record. On a different device/browser profile, start a new export instead of applying an old response.

### Demo and truthful status
**Try demo** never opens or changes a working copy, file handle or pending AI export. Its session-only marker restores the read-only preview on refresh; exit resumes normal library hydration. With a live library retained in the tab, the original unload guard remains installed. Pending actions, unresolved recovery and unverified drafts block demo entry. There is no editable sample or browser-copy entry path. File-backed status requires exact current revision, a live handle, verified disk bytes and matching recovery metadata. Temporary recovery must be downloaded before leaving. Demo never edits retained data.

Exceptional rescue offers **Keep copy & go back** without deleting bytes or treating a download as verified. Read-only demo is allowed only after acknowledgment with durable data and no pending/conflicted/volatile operation. Create returns to protection while unsaved data exists; Open must match and verify the retained candidate. Refresh rechecks the guard.

Clean-welcome admission requires explicit saved flags and complete matching dataset/revision/native snapshot metadata. Missing flags, malformed values, absent hashes and legacy browser migration remain protective. New file activation stages an unsaved checkpoint before verification; only verified readback plus metadata CAS marks it clean. An incoming legacy file cannot replace a different preserved original or its local mirror, including a newer other-tab original.
