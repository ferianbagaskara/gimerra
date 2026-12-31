# Changelog

Track notable changes here, using a Keep a Changelog-inspired structure. App versions follow Semantic Versioning, separately from the JSON and AI Sync contract versions. `package.json` is the app version source.

## [Unreleased]

### Added
- Focused production UX regression for shared demo/real settings, 14px task guidance, optional AI disclosure, neutral displayed ratings and recovery ordering.
- Native production accessibility gate: keyboard skip/disclosure/dialog/tab behavior, visible labels, real file status/recovery, reflow and privacy. Optional pinned external axe audit, no runtime dependency.
- Optional Chromium/Firefox/WebKit production diagnostics and explicit v1.0 readiness/origin-migration checklist.
- Automated cross-profile JSON portability and stale-file conflict checks with native Chromium file streams, including explicit recovery and AI Sync export identity.
- Release metadata consistency check in CI, reusable local performance diagnostic, actual-build upgrade check, and cross-device release/reliability checklist.

### Changed
- Keep mobile status toasts at their available readable width instead of a narrow one-word column; verify long download and short close notices in both themes and enlarged browser fonts.
- Standardize the normal welcome to Open existing file, Create new file and Try demo. Remove normal Continue/recovery actions; preserve actual unsaved/legacy data in a separate nonediting rescue view, with verified new-file export returning to explicit Open. Add identical-artifact root/project-prefix and no-PWA regression checks; keep current hosting unchanged.
- Align demo Settings with the actual app while keeping preview preferences isolated. Improve important help/error text and recovery order, make Library category metadata quieter without hiding values, rename Unanalyzed to Missing details, and disclose optional external AI sharing. Neutral C/D enjoyment labels do not change canonical file enums. Keep Overview qualifiers and complete monetary values readable, and remove the obsolete full-form price helper while retaining labeled price validation.
- Clarify first-file Open/Create guidance and share an empty first-game view across Overview and Library. Reuse native accessible disclosure/tab/skip primitives without changing schema or file behavior.
- Group verification scripts under `scripts/checks`, `scripts/browser` and `scripts/bench` with unchanged existing npm commands; clarify README and data ownership.
- Align the welcome screen with the Erra family: centered file actions and read-only demo, consistent spacing, light/dark borders, and a distinct scroll-safe recovery panel.
- Library mounts only the active responsive presentation instead of desktop and mobile copies of every row. Its 64rem breakpoint follows the browser default font, and focused controls/shared price drafts survive viewport changes.

### Fixed
- Match accessible names to visible price and language labels, use the selected page language, preserve focus across explicit file actions/dialogs, add distinct mobile save-state icons/live status, restore readable vocabulary counts, keyboard AI prompt scrolling and proper named tabpanels. Remove verified unreadable active-state fill/ink crossfades while retaining other motion.
- Reject invalid full-editor price text without silently removing a sign, characters or extra decimals. Reject numeric JSON tokens and legacy numeric strings that cannot round-trip without changing their decimal value; preserve unchanged imported precision.
- Stop ordinary edits and AI fills when a JSON revision cannot advance safely; retain verified data and exact backup access. Saving an unchanged full editor is a true no-op: no timestamp, revision, file or recovery/AI record changes, including at the last writable revision.
- Require explicit full-editor review for software conversion from Overview as well as Library; cancellation preserves all game details and exact file bytes.
- Remove engine-specific gray select bevels and reserve text/chevron space with a responsive filter layout; native keyboard controls and forced-colors dropdown arrows remain available.

Existing repository history is not retroactively assigned release numbers. The current package version remains unchanged until an explicit release decision.
