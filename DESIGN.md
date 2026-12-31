# DESIGN.md — Gimerra Visual System

Gimerra shares the **Soft Modern Consumer (Anti-Slop)** studio language across the Erra app family while keeping its own gaming identity through the Pill Controller mark, Coral-Tangerine primary CTA, and high-contrast tier pills.

## Pinned Erra v1.0.0 adoption

Source: [Erra Design System v1.0.0](https://github.com/ferianbagaskara/erra-design-system/tree/66a6813e332760d8a72698308b22adf4298e4ad7), immutable commit `66a6813e332760d8a72698308b22adf4298e4ad7`. Exact generated `tokens.css` is vendored at `src/styles/erra/tokens.css` (SHA256 `25536628083ddd5af55b8bc5dd280cb1beb88bf76ef49507bdc58582ca7252f7`). Import once in `src/styles/index.css`; map Tailwind roles to tokens, do not edit the generated file. `npm run check:erra` verifies bytes, version/provenance and import without network. Any upgrade is an explicit reviewed pin, never a floating runtime dependency. Root `data-brand="gimerra"`/`data-theme` drives the actual CSS; the legacy `dark` class is retained for standalone boot recovery. Theme follows OS until explicit app-scoped choice, including safe first paint and demo-only changes.

## 1. Visual Ratio (90 / 8 / 2)
- **90% Neutrals:** Cool off-white canvas (`#F6F7F9`) + pure white surfaces (`#FFFFFF`) in Light Mode; deep obsidian canvas (`#0F1115`) + charcoal surfaces (`#171A21`) in Dark Mode, separated strictly by `1px` hairline borders.
- **8% Semantic Accents:** High-contrast solid tier pills for `My Rating` (`S` Lemon-Gold, `A` Emerald, `B` Sky Blue, `C` Soft Taupe, `D` Soft Rose) and quiet hairline queue pills with leading status dots for `Play Priority` (`P1`–`P5`).
- **2% Primary CTA:** Coral-Tangerine (`#FF8A4C`, hover derived by a 90% accent / 10% accent-ink mix) with `#111111` ink reserved strictly for the single primary action per view (`+ Add Game`, `Copy Prompt + JSON`, `Apply Approved Fills`).

## 2. Shared Neutral Light / Dark Palette (`src/styles/index.css`)
| Role | Token | Light | Dark |
| :--- | :--- | :--- | :--- |
| Canvas | `--erra-color-canvas` / `bg-canvas` | `#F6F7F9` | `#0F1115` |
| Surface | `--erra-color-surface` / `bg-surface` | `#FFFFFF` | `#171A21` |
| Elevated | `--erra-color-elevated` / `bg-elevated` | `#FFFFFF` | `#1E222B` |
| Subtle | `--erra-color-subtle` / `bg-subtle` | `#EEF0F3` | `#222731` |
| Hairline Border | `--erra-color-border` / `border-hairline` | `#E6E8EC` | `#2A303C` |
| Primary Ink | `--erra-color-ink` / `text-ink` | `#111111` | `#F3F4F6` |
| Muted Ink | `--erra-color-muted` / `text-muted` | `#626B79` | `#9CA3AF` |
| Muted Ink on Subtle | `--erra-color-muted` / `text-muted-subtle` | `#626B79` | `#9CA3AF` |
| Active Nav Pill | `--erra-color-active` / `bg-active-pill` | `#1F2937` | `#F3F4F6` |
| Active Nav Ink | `--erra-color-active-ink` / `text-active-ink` | `#FFFFFF` | `#111111` |
| Coral CTA | `--erra-accent` / `bg-coral` | `#FF8A4C` | `#FF8A4C` |
| Coral Hover | `--color-coral-hover` / `bg-coral-hover` | derived from accent | derived from accent |
| Fixed Ink on Bright | `--erra-accent-ink` / `text-ink-fixed` | `#111111` | `#111111` |

`color-scheme: light` (`:root`) and `color-scheme: dark` (`[data-theme="dark"]`) ensure native form controls and scrollbars adapt cleanly to the selected theme.

## 3. Hard Bans (Anti-Slop Rules & Production CSP)
- NO `backdrop-blur`, glassmorphism, or heavy drop shadows (`shadow-md`, `shadow-lg`, `shadow-xl`, `shadow-2xl`).
- NO background gradients, neon dark-mode glows, or pastel-flooded card backgrounds.
- NO white text on bright fills (`#FF8A4C`, `#FDE047`, `#34D399`, `#38BDF8`, `#D6C2AE`, `#FDA4AF`) — ALWAYS use `#111111` ink in both Light and Dark Mode.
- NO emojis as UI icons — use `lucide-react` exclusively (`strokeWidth={1.75}`).
- NO game cover art — Gimerra is 100% typography + semantic badges.
- NO inline `<script>` tags or inline `style` attributes in production. Progress bars use native `<meter>` elements styled in `src/styles/index.css`; the Backlog Health bar uses `<svg>` `<rect>` segments; boot fallback UI uses `public/boot-fallback.css`.

## 4. Tier Badge & Status Mapping

### My Rating (Solid Semantic Tier Pills)
| Rating Tier / State | Background | Ink |
| :--- | :--- | :--- |
| `S — Best` | `#FDE047` (Lemon-Gold) | `#111111` |
| `A — Great` | `#34D399` (Emerald) | `#111111` |
| `B — Good` | `#38BDF8` (Sky Blue) | `#111111` |
| `C — Bad` | `#D6C2AE` (Soft Taupe) | `#111111` |
| `D — Trash` | `#FDA4AF` (Soft Rose) | `#111111` |
| `N/A — Software` / `N/A — Not Started` | Neutral tint (`#EEF0F3` / `#222731`) | Muted Ink |

### Play Priority (Quiet Hairline Queue Pills with Leading Dot)
All `P1`–`P5` pills use `rounded-full border border-hairline bg-elevated` with a crisp `tabular-nums-clean` prefix and a small leading status dot:

| Priority Queue / State | Dot / Style | Ink |
| :--- | :--- | :--- |
| `P1 — Must Play` | `#FF8A4C` (Coral-Tangerine dot) | Primary Ink |
| `P2 — High` | `#34D399` (Emerald dot) | Primary Ink |
| `P3 — Medium` | `#38BDF8` (Sky Blue dot) | Primary Ink |
| `P4 — Low` | `#D6C2AE` (Soft Taupe dot) | Primary Ink |
| `P5 — Optional` | Muted Ink dot | Primary Ink |
| `Unassigned` (blank) | Transparent + `1px dashed` hairline | Muted Ink |
| `N/A — Software` | Neutral tint (`#EEF0F3` / `#222731`) | Muted Ink |

## 5. Typography, Geometry & Layout Shell
- **Font:** `'Plus Jakarta Sans', system-ui, sans-serif` (weights 400, 500, 600, 700) bundled via `@fontsource/plus-jakarta-sans`.
- **Numbers:** Apply `.tabular-nums-clean` (`font-variant-numeric: tabular-nums lining-nums`) on all prices, counts, and percentages.
- **Type Scale:**
  - Page title (`h1`): `20px` SemiBold (`600`), `26px` line-height, tracking `-0.025em`.
  - Section headings (`h2`): `16px` SemiBold (`600`).
  - Body text, navigation & standard controls: `14px` Regular/Medium (`400`/`500`), line-height `1.5`.
  - Metadata labels, chips & table headers: `12px` Medium (`500`).
  - KPI figures: `30px` desktop / `24px` mobile, Bold (`700`), line-height `1.15`.
- **Radii & Spacing:**
  - Cards: `rounded-3xl` (`24px`) desktop, `rounded-2xl` (`16px`) mobile/inner blocks.
  - Card padding: `20px` (canonical desktop padding token) desktop, `16px` (canonical mobile padding token) mobile. Grid and section gaps: `16px` (`gap-4`, `space-y-4`).
  - Inputs & selects: `rounded-xl` (`12px`). Pills, buttons, nav dock: `rounded-full`.
- **Container & Gutters:** `--erra-layout-max-width` centered 1200px container including 24px desktop and 16px compact gutters horizontal gutters (`box-sizing: border-box`).
- **Desktop Header (`>= 1024px`):** `82px` height using `lg:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)]` so the `50px` pill navigation dock (`p-[4px]`, `1px` border, `40px` inner tab buttons) is truly centered between the wordmark lockup and the 4 right-side controls (`File status ▾`, Eye privacy toggle, Settings gear, `+ Add Game`). Desktop controls are 40px. At 1024–1199px compact Add to its named icon to preserve an actually centered dock and full file-status label; full text returns at 1200px.
- **Desktop KPI Baseline:** `82px` header + `8px` main top padding + `26px` heading row + `12px` gap (`!mt-3`) aligns Overview and Insights KPI cards at `y = 128px`, with `min-height: 156px` (expanding cleanly for real content). On Insights, the `40px` desktop `Exclude N/A — Software` switch uses `-my-[7px]` so the heading row remains `26px` tall without shrinking the control.
- **Tablet & Mobile Shell (`< 1024px`):** `76px` header (`h-[76px]`); controls and touch targets stay `>= 44px` (`h-11`). Navigation moves to a centered fit-based floating bottom dock (`w-fit`, `rounded-full`) with icon positioned directly above the label (`min-h-[48px]`, `12px` compact label), safe-area clearance (`env(safe-area-inset-bottom)`), and zero overflow at `320px`.
- **Compact Dropdowns:** File status menu (`w-64`) and Settings popover (`w-72`) are viewport-clamped (`left-4 right-4` on mobile), dismiss on outside click or `Escape`, and restore keyboard focus to the trigger button.
- **Interactive Cursor & Accessibility:**
  - `@layer base` enforces `cursor: pointer` on enabled buttons, links, selects, summaries, and `[role="button"]`, and `cursor: not-allowed` on disabled controls.
  - Global `:focus-visible` outline (`2px solid var(--color-ink)`, `2px` offset).
  - Active nav tabs use `aria-current="page"`; Settings segments, Eye toggle, and filter toggles use `aria-pressed`; modal tab strips use `role="tablist"` / `role="tab"` / `aria-selected`.
  - Library desktop table uses `<caption>`, native `<tr>` rows (`h-[52px]`), `<th scope="row">`, and an explicit Edit button column. Mobile cards use `<article>` with real `<button>` actions.
  - All dialogs render via `AccessibleDialog` with `role="dialog"`, `aria-modal="true"`, CSS scroll lock (`body:has([data-gimerra-dialog="true"])`), `Tab`/`Shift+Tab` focus trap, `Escape` dismissal, and focus restoration to the trigger.
- **Standard Modals & Welcome:** Centered `560px` (`max-w-[560px]`) panel for `WelcomeScreen` (with exactly Open existing file / Create new file / read-only Try demo; exceptional rescue is separate), `GameFormModal`, `VocabularyManagerModal`, and `ErrorBoundary`. `AiSyncModal` stays `max-w-3xl` for diff review legibility.
- **Resumable AI Sync:** Retain the two-step Export & Prompt / Import & Review design and the wider diff dialog. Show the actual pending status, temporary page-only warning when browser storage is unavailable, and a clear **Start new export** action with previous-response invalidation guidance. Distinguish malformed response, stale library and different export; disable unavailable actions during verification, preserve explicit review/approval and show applied only after verified persistence. Pending status scrolls with content; compact two-column export footer and independently reachable review footer must fit even short mobile viewports.
- **Brand Mark:** Pill Controller SVG (`#111111` body in Light Mode / `#F3F4F6` body in Dark Mode with cutout D-pad and `#FF8A4C` circular button) beside bold `Gimerra` wordmark only (no subtitle).


## Erra welcome-screen contract

- The welcome and loading gates use a separate CSS-only `60rem` threshold; the actual browser default font determines the breakpoint. Do not change the Library or live-app navigation threshold. Header is the existing mark/wordmark and Settings (no duplicate logo in the card), 1200px maximum frame, 82px desktop / 76px mobile height, 24px/16px gutters. Keep the loading gate non-editable.
- Use a flexible main area and auto block margins: center the ≤560px **border-box** card in the remaining viewport under the header, with 32px desktop / 24px mobile outer vertical padding. Tall recovery content or a short device scrolls naturally from the top; no fixed clipping/overflow trap. Card is 1px structural border, shadowless, 24px/16px radius, 20px/16px padding.
- Left-aligned 20/26px semibold title (−.025em tracking), 14/21px muted subtitle 8px below. After 20px, stack full-width 40px minimum desktop / 44px touch/small actions with 8px gap, 16px icons, borderless brand-filled Open and elevated neutral outlined Create. Wrap text and grow control height when needed. Demo shares the neutral outlined action in the same 8px-gap group; muted 14/21px explanation follows by 8px. Privacy notes use the single subtle divider and 16px HardDrive icon, 14/21px copy with no automatic-sync claim.
- Preserve dirty/temporary/unsupported and failed-file warnings before actions, and group recovery Download/Save in an elevated 16px-radius/padding structural panel, 16/22 heading and 14/21 copy. Keep this exceptional screen separate from normal Open/Create/Demo; offer non-destructive Back and a separate explicit two-step discard. Preserve full-width safe controls. Long names wrap. Distinct status and permission guards remain truthful; no browser-copy editor. `test:erra-welcome` measures production geometry, actual font preferences, keyboard/EN/ID, unsupported, invalid-file and dirty recovery behavior.

## Comfort and progressive disclosure
- Shared Erra navigation, card dimensions, neutral active pills, keyboard and theme behavior apply to live and demo views. Demo uses a clearly labeled neutral notice and explicit Exit; mutation buttons are absent, not deceptively disabled, and sample row names are plain text. Local demonstration theme/language/privacy controls do not modify live data or preferences.
- Show essential fields and controls first. Collapsed optional purchase and AI details show existing values or a count (mask prices if privacy is active); use named buttons with aria-expanded and retain state across collapse. Library advanced filters have a visible count and textual selected-value summary, and reset returns focus to search. Maintain minimum mobile touch targets and 16px editable inputs on small viewports.
- File status copy describes actual durability. Only a verified clean linked file is “Saved to file”; a detached copy is “Recovery copy” and cannot be edited, volatile recovery is “Temporary copy,” and saving/conflict/permission loss remain distinct. Keep existing recovery and backup controls.

- Recovery actions are explicit: **Download recovery JSON**, **Save recovery to new file**, or confirmed discard. Rescue is separate from ordinary welcome and never auto-enters editing; verified save-as returns to welcome. On refresh use **Open existing file**; never present recovered browser data as a saved file.
- Keep the responsive Erra layout, but disable mutations while the file is saving or disconnected. Unsupported browsers explain the direct-file requirement and offer read-only demo/recovery download. Download feedback says requested, not that a particular disk file was updated.

## Library quick edits
- Native compact status/rating/store selects commit one field through the existing file-only save path; keep controls mounted but disabled while a file commit is pending or blocked. Software conversions open the full editor for explicit review. Rating stays locked for Software.
- Click the price itself (no pencil or persistent help/actions). Enter or blur/click-away commits once; Escape cancels. Use locale-aware parsing, original untouched precision, and actionable invalid-input feedback. Blank remains 0/free-or-unrecorded. Invalid drafts stay correctable and block competing mutations or navigation; resize transfers the single active draft, and the Eye action cancels before blur. Blur never moves focus back to the edited cell; completed outside taps are accepted, not uncompleted drags or swipes without blur.
- Use a single right-aligned **Pencil (16px) + Edit** button in the rightmost table cell / bottom-right mobile action row with `Edit {name}` accessible name, 32px minimum desktop height and 44px mobile/tablet height below 1024px. Titles are plain row headings, not duplicate actions. Native mobile selects/inputs use 16px text.
- Read-only demo keeps plain values without editable controls. No per-cell saved claim: only the verified file status communicates success. If a filter removes a changed row, focus moves to search; otherwise preserve keyboard position.

## Library selected-value readability
- The desktop Game cell groups title, priority, experience and category metadata; separate Status, Rating, Store, Price and Edit columns retain scanning and sorting/filtering. Table reflows to cards below Tailwind `lg` (64rem, 1024px at a 16px default browser font); use the identical media query in rendering, compact control CSS and price blur. Mount only the active presentation (not a hidden duplicate native-option tree). Resolve focus by stable game ID and control name and keep the parent-owned price draft during resize. No clipped selected values, forced tiny labels, or whole-page horizontal scrolling.
- A real native select covers each quick-edit control and owns focus, accessible name, options and selection. Its visible value wraps next to a fixed chevron, so arbitrary long store names and enum labels remain fully readable. No custom popup or duplicate accessible control. The price trigger also wraps if needed, and the compact input plus error remains inside its cell. Full and inline price input retain invalid nonempty text for correction, reject lossy decimal amounts, and preserve untouched imported precision; normal formatting/grouping must never silently change the requested value. Focus/hover/disabled states and 44px touch targets remain meaningful.

## Scoped adoption exceptions / evidence (29 Dec 2026)
| Erra v1.0.0 pattern | Scope and reason | Validation / revisit |
| --- | --- | --- |
| 40px standard control, 12px radius | Fine-pointer dense Library row controls/Edit actions retain 32px minimum; coarse/touch quick-select rows use ≥44px; price editor seamless Enter/blur with Escape cancellation. Existing compact metadata chips remain app-owned. | Browser measurements, keyboard and inline/recovery regression; revisit when content grows. |
| 560px centered dialog | Game editor retains mobile bottom-sheet behavior for its long form; AI Sync review uses wider 768px dialog, Safe Close narrower confirmation, welcome shares the centered shell with exceptional document rescue separated from its three normal actions. | Existing production UX, save/recovery and AI Sync tests; revisit on those workflows changing. |
| Semantic colors | Game-specific rating/priority/chart tier colors remain distinct from shared file-operation status semantics, with text labels and fixed dark ink on bright fills. | Existing anti-slop and semantic checks, both themes. |
| Card breakpoints and brand | Existing card radius/padding step at 768px for intermediate screens; compact 16px shell gutters persist below 1024. Pill Controller has a compact 19px mark and wider aspect ratio to fit utilities; preserve identity. | Viewport matrix, no header collision; revisit if navigation count changes. |
| Boot recovery | `public/boot-fallback.css` keeps its standalone minimal palette/geometry because it must work when the application JS/CSS fails; bootstrap syncs canonical theme attribute and legacy class. | Existing asset/safe recovery and startup regression; revisit on boot architecture change. |

The production `npm run verify:ci` gate includes `check:erra` and `test:erra` browser measurements in the existing full suite. These adoption checks cover synthetic editable file sessions, actual `/gimerra/` base path, desktop/mobile themes and EN/ID labels, system/explicit theme startup and demo restoration, long text/price fit, keyboard and responsive geometry. This is scoped token adoption, not a claim of complete Erra conformance. Physical OS pickers/devices, actual Safari/Edge, screen readers and true browser zoom are not covered by Chromium viewport-equivalent checks. See the optional cross-engine diagnostics in [docs/RELIABILITY.md](docs/RELIABILITY.md) for separate engine evidence.

## Border roles (Erra v1.0.0)
Use the canonical pinned tokens through `border-hairline` and `border-control` aliases. Shared structures (nav dock/segmented group, card, table frame, popover, dialog, toast and separator) use the subtle `--erra-color-border`; existing framed fields, neutral secondary actions and file/privacy/settings utilities use 1px solid `--erra-color-control-border`. Fill-based primary/active controls, unboxed dialog X/menu rows/text actions have no visible extra border. Domain badges, static metadata, dashed empty/review states and disabled styling remain distinct, not interactive lookalikes. Library status/rating/store/price/Edit all use the 12px control radius and same border. Keyboard-visible focus is the separate 2px canonical ring (2px offset), including the visible native-select wrapper; pointer-only activation is not given an extra ring; native-select pointer modality is cleared on keyboard input so Chromium programmatic refocus cannot show a mouse-only double ring. The standalone boot recovery sheet mirrors these semantic fallback colors to remain usable even if the app stylesheet is missing. `npm run test:erra-borders` measures real rendered role boundaries and states on the production `/gimerra/` entry.

### Native framed selectors

Form, filter, settings and Overview status selectors use `FramedSelect`: a real native select with canonical control border/background, `appearance:none` and a muted 14px Lucide chevron with reserved text space. Forced-colors mode restores the system arrow. Library inline selectors retain their separate wrapping labels. Reflow toolbar/select grids before selected labels clip, including intermediate viewports. Keyboard, labels, options and the native popup remain native; no custom dropdown widget, inline styles or CSP relaxation. Review Software status conversion through full Edit on both Overview and Library.

### Native accessibility and first-file guidance

Use `SkipToMain` as the first keyboard-reachable action. Focus the real main landmark on a successful explicit Open/Create or Close/Switch transition, without changing the URL or interfering with a form. Header file/settings popovers are named native disclosures with `aria-expanded`/`aria-controls`, ordinary Tab order and Escape/action return focus; they are not fake ARIA menus or modal dialogs. Tab/pointer departure closes the disclosure without stealing focus, and Escape restores the opener only while focus remains inside the disclosure. A persistent polite status announces the verified file state, and the mobile file button uses distinct shape icons instead of color alone. Keep detailed alerts available without duplicating them in the status announcement.

`SegmentedTabs` and `SegmentedTabPanel` implement real native-button tab relationships, one enabled selected tab stop and ArrowLeft/Right/Home/End. Disabled AI steps remain unavailable; inactive panels are hidden. The modal focus trap skips non-sequential/disabled controls, and prompt text is a named focusable scroll region. UI language drives the document language (including isolated demo changes, restored on exit). When a state changes both active fill and foreground ink, switch them immediately together; never interpolate through unreadable mid-colors. Keep other appropriate hover/geometry motion. Visible labels must appear in accessible names; price masking must also remove values from the accessibility tree. Stable internal control keys preserve inline focus independently of changing displayed amounts. Use shared `EmptyLibraryState` in empty Overview/Library, with genuine first-game action only when writable and no zero-record AI prompt CTA. Welcome guidance: open an existing JSON or create a new empty file and choose its location; retain explicit unsupported/recovery distinctions. No account, onboarding tour, automatic file write or browser-edit fallback is implied by the help.

## Focused usability refinement (30 Dec 2026)

- The real app already uses Eye + Settings. Read-only demo now shares the same native appearance/language controls and disclosure pattern, rather than teaching separate instant toggles. Demo state remains isolated: no changes to live preferences, file contents or pending AI tickets. Theme/language segments use 40px desktop and 44px compact minimum height, readable 14px labels and named native groups.
- Task-critical welcome/file guidance, error explanations, currency-denomination guidance and AI session/privacy copy use 14px body text. 12px remains for secondary category metadata, table labels and counts. Normal welcome groups exactly Open existing file, Create new file and Try demo with 8px gaps; demo explanation follows the group and only privacy has a divider. A separate exceptional rescue view has Download recovery JSON, safe new-file export and confirmed discard; never mix recovery with normal actions. Long/short screens scroll naturally; do not hide actions to force above-fold screenshots.
- Category values remain fully visible and searchable, displayed as a quiet separated text line instead of many filled chips competing with the game title and actual editing controls. No title, category, filter or user action is removed. The advanced filter label is Missing details, not Unanalyzed: AI use is optional.
- Displayed C/D ratings use neutral enjoyment labels (C Mixed, D Not for me; localized equivalents); canonical JSON values, ordering and AI contracts remain unchanged. Editing a displayed rating persists the original enum only. Viewing the UI never migrates user data.
- Overview keeps complete monetary values and 14px metric qualifiers. At 384–639px with a 16px root size, the two simple count cards share a row; cost and optional details retain full width. Larger default fonts naturally switch back to a single column.
- AI Sync retains its two real steps, resumable verified ticket and explicit approvals. Before pending-export details and copying controls, show that nothing is uploaded automatically, what the external provider can read, and which purchase/game metadata is omitted. This is not a privacy claim about the external provider.
- `npm run test:ux-refinement` verifies the new visible/keyboard behavior in production at 320, 390 and 1440px, both themes/languages, supported and unsupported editing states, full category visibility, exact stored rating values, recovery ordering and clear AI sharing copy. A 320×640 English/Indonesian check holds font loading, verifies initial Open/Create visibility, then repeats after fonts settle; initial sharing disclosure stays in view. Existing full safety/a11y/inline/AI suites remain required. Physical devices, native OS pickers and real screen readers need owner testing.

### Everyday task flow
- Keep Erra's existing shell and spacious cards. On compact screens, the Library search and status remain immediately available, with the result count alongside **Filters & sort**. Sort and advanced options share that disclosure; the chosen sort is still visible when closed. Desktop keeps direct sort. Advanced selections have individually removable, wrapping chips and a clear-all action. A direct search or status selection remains visible in its own field, not another redundant chip.
- Browsing state (search, filters, sort and disclosure) is memory-only for the current open-file session, and survives navigating between main pages. Closing or switching a file resets it; the demo has its own isolated view state. Contextual Overview actions intentionally open the matching Library set (currently playing, missing optional details or not yet started); they never edit data.
- Mobile Library cards show the title, status, rating and priority before purchase information and optional tag text; all inline fields are reachable, long values wrap and edit actions keep the existing hit areas. Full title actions on Overview wrap instead of clipping. A rapid add accepted by the file-save pipeline shows neutral feedback; if filters might hide the new entry, say so without discarding the user's search. Only verified file status means saved to disk.
- `npm run test:task-flow` checks the production UI in Chromium with synthetic files at 320/390/1440px in English and Indonesian, light and dark themes, keyboard-responsive sort, filter continuity and one-click removal, direct contextual navigation, filtered add feedback, fresh file session and forced colors. It measures geometry and verifies actual saved JSON via the scripted file harness; real device, native picker and assistive technology checks remain manual.

### Portable three-action welcome
Use exactly Open existing file (brand primary), Create new file and Try demo (neutral secondary), stacked with 8px gaps. Place demo guidance after the group. Retain one privacy divider and the shared text: “Your data stays in your JSON file. No account or automatic sync.” and “To continue on another device, transfer the latest file or wait for cloud sync to finish.” Keep canonical 560px card, theme and responsive spacing. Genuine unsaved/legacy rescue remains nonediting and visually separate; downloads never clear its guard.

Exceptional rescue offers **Keep copy & go back** without deleting bytes or treating a download as verified. Read-only demo is allowed only after acknowledgment with durable data and no pending/conflicted/volatile operation. Create returns to protection while unsaved data exists; Open must match and verify the retained candidate. Refresh rechecks the guard.
