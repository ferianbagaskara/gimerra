# Changelog

Track notable changes here, using a Keep a Changelog-inspired structure. App versions follow Semantic Versioning, separately from the JSON and AI Sync contract versions. `package.json` is the app version source.

## [Unreleased]

### Added
- Automated cross-profile JSON portability and stale-file conflict checks with native Chromium file streams, including explicit recovery and AI Sync export identity.
- Release metadata consistency check in CI, reusable local performance diagnostic, actual-build upgrade check, and cross-device release/reliability checklist.

### Changed
- Align the welcome screen with the Erra family: centered file actions and read-only demo, consistent spacing, light/dark borders, and a distinct scroll-safe recovery panel.
- Library mounts only the active responsive presentation instead of desktop and mobile copies of every row. Its 64rem breakpoint follows the browser default font, and focused controls/shared price drafts survive viewport changes.

Existing repository history is not retroactively assigned release numbers. The current package version remains unchanged until an explicit release decision.
