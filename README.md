# Gimerra

Gimerra is a private, local-first game library tracker for your backlog, ratings, and game spending. It runs right in your browser and keeps everything in a single `gimerra-data.json` file on your own device.

**Live app:** [https://ferianbagaskara.github.io/gimerra/](https://ferianbagaskara.github.io/gimerra/)

## What You Can Track

- **Overview:** Your playable library count, completion rate, unplayed backlog value, and games missing optional details — plus **Currently Playing** (with quick status updates), **Up Next — Must Play** (`P1 — Must Play` games with one-click **Start Playing**), and **Replay Later**.
- **Library:** Change status, rating and store directly in the table or responsive cards. Full selected values stay readable, including long store names. Click a price to edit it. Press **Enter** or click away to save; press **Escape** to cancel. Invalid input stays available for correction, and hiding prices cancels any open price draft. Software conversions still use **Edit** because they reset game-only details. Your full catalog with search, sorting, and filters for Status, Priority (`P1`–`P5`), Rating (`S`–`D`), Experience, Category, Store, and **Unanalyzed** games.
- **Insights:** Total spent, average price (overall and paid average), zero-price games count, **Backlog Health**, **Spend by Status**, **Spend by Store**, and your **Taste Profile** (top experiences and categories from `S — Best` and `A — Great` games), with an **Exclude N/A — Software** toggle.

## How to Use

### 1. Try it first
1. Open [https://ferianbagaskara.github.io/gimerra/](https://ferianbagaskara.github.io/gimerra/).
2. Click **Try demo** to explore the actual Overview, Library and Insights with sample games, without changing any file or library. The preview is read-only; its filters and display controls are temporary. Click **Exit demo** when ready. Refreshing the same tab keeps the preview isolated.
3. Editing always requires your own writable JSON file. There is no editable browser-only library.

### 2. Start with your own library
1. Use a browser with direct file access, such as desktop Chrome or Edge. Click **Create new file** or **Open existing file**, choose your JSON file, and grant read/write permission.
2. Changes save directly to that file. **Saved to file** means the write was reread and verified. Wait for it before closing or switching devices. A failed save pauses editing; retry with permission or download recovery JSON.
3. After refreshing or restarting, use **Open existing file** to reconnect. Your last selected tab returns after opening. A cached copy is emergency recovery only, never an editable replacement for your file.
4. An older browser-only draft is kept intact. **Download recovery JSON** preserves its captured source, or **Save recovery to new file** writes and verifies it into a new empty file before editing. Creating a file never overwrites a nonempty target. If recovery differs from the selected file, Gimerra stops rather than guessing which is newer.
5. Gimerra is not a device-sync service. Use the same JSON in a cloud-synced folder and wait for that service to finish syncing, or transfer the latest JSON yourself. Do not edit the file on multiple devices at once.

### 3. Browsers without direct file access
Editing is unavailable. Use **Try demo** for a read-only preview, or **Download recovery JSON** to rescue an existing draft. Then open the JSON in a supported desktop browser. Downloading a JSON does not update your original file or prove that a cloud-folder sync finished.

### 4. Fill missing tags with AI Sync (Bring Your Own LLM)
1. Add games with **Game Name**, **Backlog Status** and **My Rating**. You can expand **Purchase details** for price and store, and optionally fill priority, experience and categories yourself. AI Sync only proposes missing optional details; review before applying.
2. Open **AI Sync (Prompt & Merge)** from the file status menu (or click **Sync JSON** on **Overview**).
3. In **1. Export & Prompt**, click **Copy Prompt + JSON** (or **Copy Prompt Only** and **Download JSON**) and paste it into any AI chat (ChatGPT, Claude, Gemini, etc.).
4. You can close AI Sync, refresh, or restart the same browser. Reconnect the same unchanged file, then reopen AI Sync to resume the exact pending export if your library has not changed. If you choose **Start new export**, the previous response becomes invalid.
5. In **2. Import & Review**, paste the AI's JSON response (or click **Upload .json**), click **Analyze JSON**, review the proposed fills, opt in to any tags under **Approve New Vocabulary Tags**, and click **Apply Approved Fills**.

AI Sync only fills blank **Play Priority** (`P1`–`P5`), **Gameplay Experience**, and **Categories**. Any attempted edits to read-only fields, deletions, or invented games are automatically blocked. A changed library, different export, or response from another library is rejected. Responses are reviewed again after reopening; pasted responses and approvals are not stored. Exports made before this resumable-export update have no recorded identity and must be started again. If browser storage is unavailable, a temporary export is usable only on the current page; applying requires verified storage, a valid current export, and a writable linked file. An applied notice appears only after exact file readback and matching recovery metadata are verified. If a write fails, proposed changes remain recoverable and editing pauses; they are not reported as saved. If that temporary export was never saved, start a new export once storage is restored. Gimerra stores only minimal pending export identity and a fingerprint, not a duplicate of your library, prompt or response.

### Quick Tips
- **Hide prices:** Click the eye button in the header to mask all prices as `••••••` across views. The collapsed purchase summary is also masked. Expand **Purchase details** deliberately to see or edit the amount.
- **Library filters:** Search and status are always visible beside sorting; expand **More filters** for priority, rating, experience, category, store, and unanalyzed games. Active filters stay listed even when collapsed, and **Clear filters** returns to the full library.
- **Priority vs rating:** P1 is highest play priority, P5 is optional; S–D is your own enjoyment rating. These are independent.
- **Prices & insights:** Enter the amount you paid; this JSON version uses 0 for both free and unrecorded prices. The zero-price count includes both. Completion excludes software, and unplayed backlog cost covers games marked Not Started.
- **File status menu:** Click the status pill in the header (**Saved to file** / **Saving…** / **Unsaved changes**) to check save status, click **Download backup JSON**, open **AI Sync (Prompt & Merge)**, or **Close / Switch file**.
- **Settings (gear button):** Switch between **Light** and **Dark** mode, toggle **English** and **Indonesia**, choose a display currency (`IDR`, `USD`, `JPY`, `EUR`, or `GBP` — sets this library’s display unit and formatting, keeping all stored numbers untouched; no conversion), and open **Manage Vocabularies** to customize your **Stores**, **Experiences**, and **Categories**.
- **Non-game software:** Saving **Backlog Status** to `N/A — Software` sets **My Rating** and **Play Priority** to `N/A — Software` and clears AI tags so utilities stay separate from your playable backlog.
- **Sync across devices:** Save your `gimerra-data.json` inside your own synced folder, such as Google Drive, OneDrive, iCloud, or Syncthing.

## Privacy & Your Data

Gimerra has no server, no login, and no tracking. Everything runs locally in your browser inside your own `gimerra-data.json` file, and nothing is sent over the internet unless you choose to paste or upload your JSON into an external AI tool during AI Sync.

For technical details on IndexedDB working copies, `gimerra:*` browser storage, schema migration, hardened file saves, conflict handling, production CSP, and recovery backups, see [Storage, Recovery & Reliability](docs/STORAGE_AND_RECOVERY.md).

## Run Locally

If you want to run Gimerra on your own computer:

```bash
npm ci
npm run dev
npm run build
```

For full typecheck, lint, unit test, anti-slop, JSON validation, and browser regression commands (`npm run test:browser`), see [Storage, Recovery & Reliability](docs/STORAGE_AND_RECOVERY.md#verification-scripts).

## CI and releases

The shared [Erra CI contract](docs/CI.md) covers the pinned toolchain, full local gate, pull-request checks, and main-only Pages deployment. Run `npm run verify:ci` after the documented setup. Required checks must still be enabled in repository settings by a maintainer. See the [release checklist](docs/RELEASE.md), [changelog](CHANGELOG.md), and [reliability evidence and device checklist](docs/RELIABILITY.md). `npm run benchmark:local` measures the built app with synthetic data; elapsed time is diagnostic, not a flaky CI threshold.
