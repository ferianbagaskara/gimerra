---
name: gimerra-llm-sync
description: Protects the Bring-Your-Own-LLM JSON prompt builder, versioned export contract, validation engine, and safe blank-only diff merge workflow in Gimerra. Use whenever editing src/lib/aiSync/ or AiSyncModal.tsx.
---

# Gimerra BYO-LLM Sync Contract

## Automated Validator
```bash
node .agents/skills/gimerra-llm-sync/scripts/validate-gimerra-json.mjs example-gimerra-data.json
```

## Non-Negotiable Safety Rules
1. **Minimized Versioned Export Identity:** Step 1 creates or resumes an `aiSync` envelope (`contractVersion: 1`, `datasetId`, `baseRevision`, `exportId`, `sessionId`, `exportedAt`) and omits `boughtPrice`, `gameStore`, `addedAt`, `updatedAt`, `settings`, and `vocabularies.stores`. Step 2 unconditionally requires `aiSync`, rejects missing/mismatched `datasetId`, stale `baseRevision`, mismatched `exportId`/`sessionId`, duplicate/dangerous JSON keys (`__proto__`, `constructor`, `prototype`), duplicate game IDs, malformed UTF-8, and payloads over 10 MiB.
2. **Blank-Only Fills & Apply-Time Revalidation:** Only populate `playPriority` (when `""`, allowed: `"P1 — Must Play"`, `"P2 — High"`, `"P3 — Medium"`, `"P4 — Low"`, `"P5 — Optional"`), `gameplayExperience` (when `""`), and `category` (when `[]`). Revalidate session identity, revision, explicit novel tag approval, and every still-blank eligible field against live state at application time; never overwrite existing non-empty values.
3. **Read-Only Protection:** Automatically reject and surface warnings for any LLM attempt to modify `id`, `name`, `backlogStatus`, `myRating`, `boughtPrice`, `gameStore`, `addedAt`, or `updatedAt`, or to remove/invent game records.
4. **Skip Software:** Never enrich entries with `backlogStatus === "N/A — Software"`.
5. **Vocabulary Discipline:** Inject live `vocabularies.experiences` and `vocabularies.categories` into the prompt. Any new tag proposed by the LLM is surfaced in Step 2 with opt-in approval checkboxes before adding to `vocabularies`.
6. **Fence Stripping:** Step 2 paste input MUST tolerate raw JSON or markdown-fenced (` ```json ... ``` `) LLM output.
7. **Resumable pending export:** Use the single versioned `ai-sync-pending` record in the app-owned working-copy store: exact original export identity and full-document canonical SHA-256 only. No raw library, prompt, response or approval persistence. Compare the validated active document and pending ticket transactionally on resume/regenerate; explicit Start new export replaces the old token, content change invalidates it, identical reopen retains it. Do not infer unrecorded pre-update sessions. On unavailable storage a temporary exact in-memory export may be copied/reviewed, but applying requires a verified durable ticket. Recheck on copy/download/review/apply, discard late async results after close/regenerate, and atomically consume the matching pending ticket with the document CAS; require a writable linked file, await exact disk readback and matching recovery metadata CAS before success. If file write fails after the recovery transaction, show unsaved recoverable changes and pause editing; never toast applied/saved.
8. **Verification:** Test same-browser close/reopen, refresh/restart, same-revision different content, different library, explicit regenerate, other-tab stale apply/edit, corrupted/blocked ticket storage, failed commit, late response file read, strict fenced/duplicate/dangerous input, blank-only successful apply and sibling storage isolation. Never loosen validation or generate an ID to match a pasted response.
