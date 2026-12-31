# Gimerra

A private, local-first game library tracker for your backlog, personal ratings and game spending. Your collection belongs to you, in a single portable JSON file.

[Open Gimerra](https://ferianbagaskara.github.io/gimerra/)

## What it does

- **Overview:** See your playable library, completion rate, backlog spending, currently playing games, replay list and highest-priority games.
- **Library:** Search, sort and filter your collection. On smaller screens, open Filters & sort for advanced options and sorting. Your current search and filters stay in place as you move between pages until you switch files. Change status, rating and store directly in the table or mobile cards. Click a price to edit it; press Enter or click away to save, or Escape to cancel. Use Edit for the full game details.
- **Insights:** Review total and average spending, zero-price games, backlog health, store/status breakdowns, and the experiences and categories you enjoy most.

## Getting started

1. Open the [live app](https://ferianbagaskara.github.io/gimerra/) and choose **Try demo** to explore the real views without changing any personal data.
2. In a browser that supports writable file access (such as desktop Chrome or Edge), choose **Create new file** or **Open existing file**. Choose your JSON file and grant read/write permission.
3. Add games with a name, backlog status and personal rating. Purchase details and AI tags are optional.
4. Wait for **Saved to file** before closing or moving to another device. After a refresh, browser restart or Close / Switch file, use **Open existing file** to edit again. The normal welcome has only Open existing file, Create new file and Try demo.

On browsers without writable file access, Open/Create are disabled. Use the read-only demo or download a retained recovery copy, then open it in a supported browser. An editable browser-only library is not available.

## Data ownership and safety

- No account, backend, automatic sync or tracking. Changes are written to your chosen JSON file and reread before Gimerra reports **Saved to file**.
- Use the file status menu to **Download backup JSON** or **Close / Switch file**. A download is a separate backup, not a save to the linked file.
- To continue on another device, close the first session, transfer the latest file or wait for your cloud-folder provider to finish syncing, then open that exact file. Do not edit simultaneously on multiple devices. Gimerra cannot guarantee an external sync has completed.
- Browser storage exists for emergency recovery only. If a save fails, editing pauses; retry with the proper permission or download the recovery JSON. Only genuinely unsaved/legacy data opens a separate protection screen. Download preserves it here; a verified save to a separate new empty file returns to welcome, where you explicitly open the saved JSON. Invalid or unsupported JSON is preserved, not silently overwritten.
- Gimerra rejects invalid price input, preserves unchanged imported precision, and protects against stale writes. A file that reaches the numeric revision limit remains readable and downloadable, but no further edits can be saved.

## Key features

- **Approachable ratings:** Displayed C means Mixed and D means Not for me. Existing JSON values and your saved ratings remain compatible.
- **Play priority versus rating:** P1–P5 ranks what you want to play (P1 highest); S–D is your own enjoyment rating. Backlog status is separate.
- **Spending:** Record the amount paid in your selected display currency (IDR, USD, JPY, EUR or GBP). Changing the currency label never converts stored values. Free and unrecorded prices both use 0; hide prices using the eye button.
- **Software:** Use N/A — Software to keep non-game software separate from playable backlog statistics. Quick Software status selections on Overview and Library both open the full Edit form to review the associated game-only field reset before saving.
- **Personalize:** Light/dark appearance, English/Indonesia, and customizable store, gameplay experience and category vocabularies. Use Settings for appearance, language and currency. Expand More filters for optional tags and games with missing details; AI enrichment is never required.

### Optional AI Sync (Bring Your Own LLM)

Gimerra never calls an AI provider automatically. You choose whether to share the minimized prompt and JSON export with an external tool such as ChatGPT, Gemini or Claude. That provider can read the names, status, ratings, priorities, tags, custom tag lists and export identifiers you share; prices, stores and game timestamps are excluded.

1. Open **AI Sync (Prompt & Merge)** from the file status menu or **Sync JSON** on Overview.
2. Copy the prompt and JSON into your chosen AI chat, or download the JSON and copy the prompt separately. Purchase prices, store and other unnecessary personal fields are excluded.
3. Paste or upload the returned JSON in **Import & Review**, analyze it, review every proposed fill (including any new vocabulary tags), and approve only the changes you want.

AI Sync only fills blank play priority, gameplay experience and category fields; it cannot replace existing values or invent/delete games. Reopen the same unchanged file in the same browser to resume its pending export after closing the dialog or refreshing. A changed library, different browser profile or superseded export requires a new export. Approval is applied only through the verified save pipeline. No prompts, responses or approvals are retained in browser storage.

## Hosting

The same production `dist/` works at `/gimerra/` or a site root, with Vite `base: './'` and locally bundled assets. Gimerra has no PWA, service worker or offline app cache. Loading the app requires network access; your JSON file is separate. A new domain is a different browser origin, so transfer/open the latest JSON explicitly. This does not change the current live URL or configure DNS.

## Development and verification

Use Node/npm versions pinned in `.nvmrc` and `package.json`:

```sh
npm ci
npm run dev
npm run build
# With the matching Playwright Chromium installed (see CI.md):
npm run verify:ci
```

`npm run verify:ci` is the full required gate (typecheck, lint, unit/JSON checks, anti-slop, Erra tokens, release metadata, production build, Chromium suites and native accessibility regression). Optional diagnostics: `npm run test:cross-engine`, `npm run test:upgrade`, and `npm run benchmark:local`; see the reliability guide for setup and limits.

## Documentation

- [Product requirements](PRD.md) and [Erra design adoption](DESIGN.md)
- [Storage and recovery](docs/STORAGE_AND_RECOVERY.md)
- [CI contract](docs/CI.md), [reliability and device checks](docs/RELIABILITY.md), and [release checklist](docs/RELEASE.md)
- [Changelog](CHANGELOG.md) and [contributor/agent guidance](AGENTS.md)

## License

No LICENSE file is currently included in this repository. Do not assume a software license from public visibility alone.
