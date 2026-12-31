# PRD.md — Gimerra

## 1. Product Summary
**Gimerra** is a local-first, zero-backend web application for tracking a personal video game library across any platform (Steam, EGS, PS Store, Nintendo Store, GOG, Xbox Store, etc.). All user data lives in a single portable `gimerra-data.json` file with an app-scoped IndexedDB working copy (`gimerra-working-copy`) for emergency recovery and atomic safety checks. Editing requires a directly writable file; browser-only creation, import, editing and resume are not product modes.

Its signature workflow is the **Bring-Your-Own-LLM (BYO-LLM) Sync Loop**: users log minimal details manually (`Name`, `Backlog Status`, `My Rating`; optional purchase price and store), then export or copy a strict versioned schema prompt + JSON to any LLM. The LLM studies the user's rated games and fills **only blank** `Play Priority`, `Gameplay Experience`, and `Category` fields. When re-imported, Gimerra validates the export identity (`contractVersion`, `datasetId`, `baseRevision`, `exportId`), rejects duplicate keys/IDs or stale revisions, blocks read-only field mutations, and revalidates every still-blank field before applying approved changes.

## 2. Data Model (`gimerra-data.json`)
- **Top-Level Envelope:**
  - `schemaVersion`: `1`
  - `datasetId`: stable unique library identifier (backfilled cleanly on older v1 files)
  - `revision`: monotonically increasing non-negative safe integer incremented on edits (backfilled to `0` on older v1 files); the maximum safe revision is readable/backup-capable but cannot advance
  - `exportedAt`: ISO timestamp
  - `settings`: `{ currency: "IDR" | "USD" | "JPY" | "EUR" | "GBP" }`
  - `vocabularies`: `{ stores, experiences, categories }`
  - `games`: `GameEntry[]` (unique `id` required)
- **Default Currency:** `IDR` (`Rp`), display-only symbol/formatting switcher. Switching currency never modifies stored numeric values.
- **Canonical Stored Enums:** Stored in English regardless of active UI language (`English` or `Indonesia`).

### Game Parameters
1. **`name`** (`string`, required): Title of the game.
2. **`backlogStatus`** (`enum`, default `"Not Started"`):
   `Not Started` | `Playing` | `On Hold` | `Completed` | `Abandoned` | `Replay Later` | `N/A — Software`
3. **`myRating`** (`enum`, default `"N/A — Not Started"`):
   `S — Best` | `A — Great` | `B — Good` | `C — Bad` | `D — Trash` | `N/A — Software` | `N/A — Not Started`
4. **`boughtPrice`** (`number`, editable to 2 decimals, default `0`): Numeric recorded purchase price; exact higher-precision imported values remain unchanged when not explicitly edited; free/unrecorded amounts share 0 under the existing schema. No new distinction is implied.
5. **`playPriority`** (`enum | ""`, default `""`):
   `P1 — Must Play` | `P2 — High` | `P3 — Medium` | `P4 — Low` | `P5 — Optional` | `N/A — Software` | `""` (blank / unassigned)
6. **`gameplayExperience`** (`string`, single value, default `""`): Editable vocabulary (11 defaults: `Epic Adventure`, `Narrative & Cinematic`, `Action & Power Fantasy`, `Horror & Suspense`, `Challenging & Skill-Based`, `Sandbox & Open-Ended`, `Relaxing & Cozy`, `Building & Management`, `Tactical & Strategic`, `Arcade & Quick Sessions`, `Competitive & Social`).
7. **`category`** (`string[]`, multi-tag, default `[]`): Editable vocabulary (23 defaults: `Action`, `Hack & Slash`, `Fighting`, `Stealth`, `FPS`, `Third-Person Shooter`, `RPG`, `JRPG`, `Adventure`, `Open World`, `Narrative`, `Platformer`, `Metroidvania`, `Roguelike`, `Horror`, `Survival`, `Puzzle`, `Point & Click`, `Strategy`, `Sim`, `Sandbox`, `Racing`, `Co-op`).
8. **`gameStore`** (`string`, single value, default `"N/A"`): Editable vocabulary (e.g., `N/A`, `Steam`, `EGS`, `PS Store`, `Nintendo Store`, `GOG`, `Xbox Store`).

### Smart Field Invariants
- Selecting `backlogStatus: "N/A — Software"` automatically sets `myRating` and `playPriority` to `"N/A — Software"`, clears `gameplayExperience` (`""`) and `category` (`[]`), and excludes the item from playable library metrics by default.
- An entry counts as **Needs AI Fill** when `backlogStatus !== "N/A — Software"` and any of `playPriority === ""`, `gameplayExperience === ""`, or `category.length === 0`.

## 3. Navigation, Welcome & Clean URLs
- **Welcome Screen (Centered `560px` Panel):** Standardized real actions:
  1. `Open existing file` (Coral CTA)
  2. `Create new file` (refuses non-empty target files)
  3. `Try demo` (read-only; no file or recovery writes)
  - These are the only normal welcome actions. Actual unsaved/legacy browser-only data uses a separate nonediting rescue screen. Exact Download keeps the guard; verified Save recovery to a new empty file returns to welcome for explicit Open. No normal Continue, Resume, recent-file or recovery action.
- **Header (`82px` desktop / `76px` mobile):**
  - Left: Pill Controller SVG logo + `Gimerra` wordmark (no subtitle).
  - Center (`>= 1024px`): `50px` pill dock with `40px` tabs (`Overview`, `Library`, `Insights`) using `aria-current="page"`.
  - Right: Adaptive File status pill (`Saved to file`, `Recovery copy`, `Saving...`, `Unsaved changes`, `File conflict`), Eye privacy toggle (`aria-pressed`), Settings popover (`Appearance`, `Language`, display-only `Currency`, `Manage Vocabularies`), and Coral `+ Add Game` CTA.
- **Mobile (`< 1024px`):** Centered floating bottom icon-over-label dock with safe-area clearance and zero overflow at `320px`.
- **Clean Base URL & Explicit Reopen:** No hash or query routing. On refresh, Gimerra validates retained recovery but always requires opening the actual file before editing. The last selected tab (`gimerra:activeTab`) is retained. Close/Switch also requires explicit Open; no stored handle auto-opens a file. Portable Vite base `./` supports root or project-prefix hosting without PWA, service worker or offline app cache.

## 4. Core Views
1. **Overview:** 4 KPI cards (`Playable Library`, `Completion Rate`, `Unplayed Backlog`, `Missing game details` with `Sync JSON →` shortcut), `Currently Playing`, `Up Next — Must Play` (`P1 — Must Play` unplayed picks), and compact `Replay Later` strip.
2. **Library:** Search input, filter dropdowns (`Status`, `Priority`, `Rating`, `Experience`, `Category`, `Store`), `Unanalyzed (N)` toggle, `Sort` selector, and semantic table (`<caption>`, `<th scope="row">`, explicit Edit button) / compact `<article>` cards below 64rem (1024px at a 16px browser default font). Keep title, priority, experience and category metadata together; status, rating, store and price have separate, fully readable inline controls.
3. **Insights:** `Exclude N/A — Software` toggle (default ON), 3 Spend KPIs (`Total Spent`, `Average Price`, `Zero-price Games`), SVG `Backlog Health` segmented bar, native `<meter>` `Spend Breakdown` (by status and by store), and `Taste Profile` (`S & A Rated` top experiences and categories).

## 5. Hardened 2-Step AI Sync Modal
Reachable from File menu → `AI Sync (Prompt & Merge)`, Overview's `Needs AI Fill → Sync JSON →`, and Library's `Unanalyzed` bar.
- **Step 1 — Export & Prompt:** Creates or resumes one versioned `aiSync` export (`contractVersion: 1`, `datasetId`, `baseRevision`, `exportId`, `sessionId`, `exportedAt`). Persist only versioned minimal metadata plus SHA-256 of the complete validated document in the app-owned IndexedDB record. Reconstruct the exact minimized snapshot/prompt for unchanged content after closing, refresh or same browser restart. A deliberate **Start new export** supersedes the previous token. Changing any document content (including same-ID/revision divergent data or a dataset switch) invalidates the previous ticket; a same-content reopen preserves it. No unrecorded pre-update identity can be recovered; create a new export. Storage unavailable: clearly mark temporary page-only exports and block apply until durable identity can be verified. Inject live `vocabularies` and offer `Copy Prompt Only`, `Download JSON` (sync-tagged), and primary CTA `Copy Prompt + JSON`.
- **Step 2 — Import & Review:** Bounded (10 MiB) strict JSON parser rejecting duplicate keys, duplicate game IDs, missing/mismatched `datasetId`, stale `baseRevision`, mismatched `exportId`/`sessionId`, dangerous object keys, malformed UTF-8 and excessive nesting. Distinguish malformed input, stale library and different export errors. Pasted raw responses, review and approvals stay in memory; re-review after reopening. Displays `N Enriched`, `N Blocked` (read-only mutations/deletions/invented entries), `N New Tags` (opt-in approval checkboxes), and primary CTA `Apply N Approved Fills`. Recheck exact durable document, current ticket and each still-blank eligible field and explicit novel-tag approval before applying. Commit the matching ticket consumption and next working-copy revision in one IndexedDB CAS transaction, preserving prior raw backup; notify success only after verified readback. An intervening tab edit/regeneration aborts without modifying the active library. No automatic AI upload or library schema change.


## UX Comfort Contract
- Read-only **Try demo** runs real sample views in isolated ephemeral state. Session marker is app-scoped and never embeds library data; refresh into demo mounts no live store. No editing, export or AI mutation controls. Same-tab preview preserves the live hook, linked handle and unload guard; block entry during unfinished saves/imports/AI work, volatile copies or unresolved recovery. Explicit exit restores the original gate, or safely hydrates the real library after a refreshed preview. The demo remains read-only; editable entry requires a writable JSON file.
- Game editor presents name, status and rating first; optional purchase details and AI-curated tags are collapsible and retain unsaved inputs. Only game name is required. Software conversion from either Overview or Library quick status requires explicit review in the full editor; ordinary quick status changes retain their existing one-step save. Software normalization remains identical at save; switching back before save restores in-form game fields. Unchanged imported price values must not be rounded by hidden fields. Validate the exact non-negative decimal amount on explicit price edits in both full and inline editors; invalid nonempty text remains correctable and must not mutate the file or revision. Reject imported JSON numeric tokens that cannot round-trip without changing their mathematical decimal value.
- Library presents search, status and sort first; **More filters** retains all existing advanced filters including the unanalyzed toggle and AI Sync shortcut. Selected filters and counts remain visible when closed. Clear filters restores focus to search without changing sort.
- Overview retains four KPIs and existing gaming sections. Explain completion denominator, Not Started recorded cost, and optional blank-only enrichment. No playable data means no completion rate; don't imply unknown price can be distinguished from zero. Display currency selection changes the library's stored denomination and formatting only, not pricing arithmetic.

## File-only editing and recovery contract
- Native **Create new file** / **Open existing file** are the only editable entry points. Unsupported browsers expose a read-only demo and recovery export, not editable fallback storage.
- No account or automatic cross-device sync is promised. Users transfer their latest JSON or use one cloud-synced file and wait for that service to finish. Concurrent device editing is discouraged.
- Every mutation requires a verified current file session. Saving, failed permission, disk mismatch, unverified recovery and cross-tab conflict pause mutation controls and store actions.
- Recovery download keeps captured raw bytes and does not clear unsaved status. Save recovery uses a new empty target with exact readback, leaving original/previous/legacy recovery retained. Different dirty recovery and file content cannot silently replace one another.
- AI approval remains explicit. Its guarded recovery transaction and exact file write must both verify before success. If disk save fails after recovery commit, report recoverable unsaved changes, not successful apply.

## Library inline editing
Users can update existing status, personal rating and store from the Library without opening the full form. Price editing commits with Enter or blur/click-away; Escape cancels. Keep untouched imported precision, validate input before saving, retain invalid drafts for correction, and follow the full form's blank=0 convention. Hide prices cancels before blur; a resize transfers the same draft without writing. Only accepted edits enter the existing verified file pipeline. Switching to/from Software still opens Edit because it changes additional game fields. Keep the full Edit action for all details, with matching Erra icon+text placement on desktop/mobile. Native selected values wrap if necessary, including arbitrary long store names; do not truncate selected text or force whole-page horizontal overflow.

All commits use the existing verified linked-file path. Pending, dirty, disconnected and conflicted sessions block further mutations; failed saves retain recovery. Hidden prices remain concealed, and demo remains read-only. No schema, AI contract, or storage format changes.
