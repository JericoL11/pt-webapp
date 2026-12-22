# Design system rules

How every screen in the PT Cebu app looks and behaves. Follow this when building a module, and keep it
current: if you add a shared component or change a convention, update this file in the same commit.
Mechanics (`features/mechanics`, `app/(app)/mechanics`) is the reference implementation. The clickable mock-up of every
screen is the "PT Cebu fleet service app skeleton" canvas. Related: `.claude/skills/shadcn/SKILL.md` (how to add shadcn
components), `module-checklist.md`. Data tables use TanStack Table; charts use **Chart.js** (`chart.js` + `react-chartjs-2`), never Recharts or shadcn charts (see Charts in section 5).

## 1. Principles

1. **Consistent before clever.** The same job looks and works the same everywhere: one list pattern, one form
   pattern, one way to confirm, one way to say "saved".
2. **Compose, do not copy.** Build screens from `components/ui` (shadcn) and the shared pieces in section 4.
   If you are about to copy markup from another module, it belongs in a shared component instead.
3. **Plain words.** Users are shop staff, not developers. Short sentences, no jargon, no database terms.
4. **Never rely on color alone.** Status always shows its word; icons that act always have an `aria-label`.
5. **The server decides.** The UI hides what a role cannot use (`can()`), but `requireRole()` and RLS enforce it.

## 2. Foundations (tokens live in `app/globals.css`; never hard-code a hex in a component)

| Role | Token / class | Use |
|---|---|---|
| Brand | `bg-primary` / `text-primary` (navy `#1E3A5F`) | Primary buttons, links, focus ring, active tab |
| Accent | amber `#F59E0B` (`sidebar-primary`, `chart-2`) | Sidebar active bar, one highlight per screen at most |
| Sidebar | `#0F2742` (`bg-sidebar`) | The app navigation, the header band of a window (`UrlDialog`), of every section (`SectionCard`) and the header row of every table (set once in `TableHeader`) |
| Surfaces | `bg-background`, `bg-card`, `bg-muted` | Page, panels, subtle blocks |
| Text | `text-foreground`, `text-muted-foreground` | Body, helper text and secondary lines |
| Danger | `text-destructive`, `variant="destructive"` | Delete, errors. Never for normal actions |
| Borders | `border`, `border-input`, `ring-ring` | Tables, inputs, focus |

- **Type:** Geist Sans for everything, Geist Mono (`font-mono text-xs`) only for codes such as `MEC-0001`.
  Page title `text-2xl font-semibold tracking-tight` (via `PageHeader`); section title `text-base font-semibold`;
  helper text `text-sm text-muted-foreground`.
  **Labels:** the label of a form field (Customer, Vehicle, Date) and of a value on a details page is `text-sm font-semibold text-primary`
  (brand navy, bold), so a label stands out from its value. It is set once in `FieldLabel` and in each page's `Detail`; never restyle a label by hand.
  The red `*` of a required field and the muted helper text stay as they are.
- **Radius and spacing:** use the theme radius (`rounded-md`/`rounded-lg`, set by `--radius`). Vertical rhythm is
  `space-y-6` between page sections, `space-y-4` inside a section, `gap-5` between form fields, `gap-2` between buttons.
- **Width:** forms are `max-w-2xl`; tables use the full content width; never center a form on a wide page.
- **Icons:** `lucide-react` only, 16px inside buttons (the Button handles size). Icon-only buttons need `aria-label`.
- **Dark mode:** tokens exist, but light is the supported theme for now. Do not add `dark:` overrides by hand.
- **Sidebar:** dark navy with lucide icons and collapsible groups (Overview, Operations, Finance, Administration), count
  badges, and the active item marked with an amber bar. Groups and items are filtered by role with `can()`.
- **Status badges** (the same colors in the app and in Excel exports): Pending amber · Completed green · Cancelled red ·
  Active green · Inactive grey · Paid green · Partial orange · Unpaid red · Warranty blue · Expenses pending amber ("2 expenses pending", on a repair order row, back office only) · VIP "★ VIP" in a yellow outline (a lone yellow ★ in dropdown rows). Always show the word.

## 3. Language and formats

- Sentence case everywhere ("Add mechanic", not "Add Mechanic"). Buttons start with a verb: Add, Save changes,
  Delete, Cancel, Search, Clear. The page's main action is "Add <thing>"; the form's submit repeats it.
- Money `formatMoney()` → `₱1,234.50`, right-aligned in tables (`text-right tabular-nums`). Dates `formatDate()` →
  `Dec 21, 2026`. Date and time of an event: Asia/Manila. Missing values show an em dash `—`, never "null".
- Codes and numbers: `MEC-0001`, `EMP-0001` in `font-mono text-xs`.
- Status words: Active / Inactive for people and records; Pending, Completed, Cancelled for workflow;
  Paid, Partial, Unpaid for payments. Badges: use `StatusBadge` (Active green, Inactive grey).
- Toast wording: `"<Name> was added."`, `"<Name> was updated."`, `"The <thing> was deleted."`. Errors say what to do:
  "The mechanic could not be saved. Try again."

## 4. Shared building blocks (use these; add to this list when you create one)

| Need | Use | Where |
|---|---|---|
| Page title row + actions | `PageHeader` | `components/layout/page-header.tsx` |
| Path above the title on create, edit and details pages (`Customers / Juan Dela Cruz`); the last item is the current page, highlighted in brand navy and semibold; links are grey and turn navy on hover. List pages have none | `PageBreadcrumb` | `components/layout/page-breadcrumb.tsx` |
| Loading shape for a page | `PageSkeleton` inside `<Suspense>` | `components/layout/page-skeleton.tsx` |
| Dropdown (never a bare `<select>`) | `SelectField` | `components/layout/select-field.tsx` |
| Labelled text input with error (`inputMode="decimal"` for money, `"numeric"` for counts) | `FieldText` | `components/layout/field-text.tsx` |
| Searchable dropdown (shadcn Popover + Command) with an "Others" entry for a custom name; posts one value | `ComboboxField` | `components/layout/combobox-field.tsx` |
| A titled section of a form or details page: bordered card with a navy header band (sidebar color), icon, white title and optional header actions (`variant="secondary"` buttons). Use it for every section. A table inside a `SectionCard` automatically gets a light (muted) header row instead of the navy one, so two navy bands never stack. Inside a window (`UrlDialog`, `Dialog`) the window already has the navy header, so a `SectionCard` there drops its band and border and shows only a plain navy-text title above its fields, like the Add task window (done once in `SectionCard`, nothing to do per form) | `SectionCard` | `components/layout/section-card.tsx` |
| Searchable single choice from a long list (customers, vehicles): search box matching the label and helper text, closes after a choice. Short lists use `SelectField` | `SearchSelectField` | `components/layout/search-select-field.tsx` |
| Searchable multi-select like Select2 (Popover + Command): removable chips, search box, the row under the pointer or keyboard tinted brand navy (`HIGHLIGHT`), posts one hidden input per value (`formData.getAll`). Use for "choose several", e.g. the employees of a scheduled task | `MultiSelectField` | `components/layout/multi-select-field.tsx` |
| Date picker (shadcn Popover + Calendar); shows "Dec 21, 2026", posts an ISO date; never `type="date"` | `DateField` | `components/layout/date-field.tsx` |
| Filter form on a list (Search spinner, results fade while loading, no full page reload) | `ListFilters` + `FilterSubmit` | `components/layout/list-filters.tsx` |
| The one "Loading…" pill: from the click on a link until the new page's data has loaded (`PageLoading` in the layout, `LoadingPill` inside `PageSkeleton`; do not add per page) | `PageLoading`, `LoadingPill` | `components/layout/page-loading.tsx`, `loading-pill.tsx` |
| The one full-screen loading page (blue): signing in, opening the app, reloading | `FullScreenLoading` (`AppLoading` wraps it) | `components/layout/full-screen-loading.tsx`, `app-shell.tsx` |
| The Scheduler page (back office; there is no board or tab, the calendar is the page) and, for Staff, their own "my tasks today" list (`MyWeek`, `TaskCard`): everyone's tasks by day, week, month and year with `@ilamy/calendar`, each titled with the person and narrowed by position and employee filters. Only the period on screen is loaded and it loads again as you move, so many mechanics never hit the row limit by history alone (the employee filter is the per-person view, and the library has no year view with people rows). Drag a pending task to another day or time; click an empty day or "New" to open the Add task window (a radio asks what it is for: a simple schedule or appointment, or a repair order, which then needs the order; from a repair order's own page the radio is still shown with "A repair order" selected and the order is fixed, not chosen; a repair order task is for mechanics and helpers only, so office staff are not offered, while a simple schedule or appointment can be for anyone free that day); colors come from the status tokens, never a hex (pending amber, completed green, cancelled red and struck through, painted by our own `renderEvent`, because the library paints nothing for a custom renderer); every item carries a small icon chip by kind (repair order: amber wrench, `--chart-2`; simple schedule or appointment: green calendar-clock, `--chart-4`), explained by a key above the calendar, and the Year view's dots take the same two colors | `TaskCalendar`, `MyWeek`, `TaskCard` | `features/scheduler/components/`
| On the Add repair order form (and read-only on edit), back office only: a panel to the right of the form (below it on a phone) with the mechanics and helpers who have no task on the chosen date, a search box (name, number or position), a scrolling list, and the busy ones with their task counts. On a new order each available person has a checkbox: the ticked ones get an all-day task on the order's date when it is saved (`mechanicIds`; a person who becomes busy on a new date is un-ticked) | `AvailableMechanics` | `features/scheduler/components/available-mechanics.tsx` |
| The Admin's to-do list of people without a login (`/admin/login-requests`): a table of active office employees with no login, each with an Add login button that opens a window (`UrlDialog`, `?employee=<id>`) for the username and role, then shows the one-time password until the window is closed; Admin only | `LoginRequestsTable`, `AddLoginWindow` | `features/employees/components/` |
| The mechanics' report of a finished repair order: on the Repair orders list (back office only) the last column, titled "Action", also holds a clipboard icon that, on a completed order, opens a window (`UrlDialog`, `?report=<order id>`) with each completed task's mechanic, title and service note; on a task's page the same note is the "Report summary" section below the Task section | `OrderReport` | `features/scheduler/components/order-report.tsx` |
| The note written when a record is completed, read-only or editable in place (Edit, Save changes, Cancel): a mechanic's service note on a task (required for a mechanic or helper) and an expense's summary note (optional). A module wraps it with its wording and save action (`ServiceNoteEditor`, `SummaryNoteEditor`). Both show in a "Report summary" section on the record's page and in a summary-report window opened by the clipboard icon in a row's Action column (`TaskReportButton`, `ExpenseReportButton`; greyed with a reason until the record is completed); never in a table cell and never as text in the History, which only says "… was updated" | `ReportNoteEditor` | `components/layout/report-note-editor.tsx` |
| The source of a scheduled task: a task page shows a "Source" row only when the task comes from a repair order (a link to it, with the customer for back office); a simple schedule or appointment shows no repair order at all. Opened from a repair order's Scheduled tasks (`?from=<order id>`, honoured only when it matches the task's own order), the breadcrumb reads `Repair orders / RO-… / task` and Delete returns to the order, like an expense | — | `app/(app)/scheduler/[id]/page.tsx` |
| Rows that load as you scroll | `LoadMore` + `?limit=` (`limitParam`, `listHref`) | `components/layout/load-more.tsx`, `lib/search-params.ts` |
| Tabs that live in the URL | `RecordTabs` (`?tab=history`) | `components/layout/record-tabs.tsx` |
| History tab for any record (`childLabels` tags rows of child tables, e.g. vehicles under a customer) | `RecordHistory` | `features/audit/record-history.tsx` |
| A window (modal) whose open state lives in the URL (`?edit=1`, `?vehicle=new`), so Back, reload and shared links work; closing it (X, Escape, outside click) shows the "Loading…" pill until the page behind has arrived | `UrlDialog` | `components/layout/url-dialog.tsx` |
| The "View details" icon (an eye) in a table row's Action column: opens the record's own details page. Always the first icon of the column, in every table that has a details page (Repair orders, Expenses, Customers) and in the Expenses and Scheduled tasks sections of a repair order (which add `?from=<order id>`, so the way back is the order). The name or number in the row opens it too | `ViewDetailsButton` | `components/layout/view-details-button.tsx` |
| Title shown on hover or focus of an icon-only button ("Edit", "Delete"); the button keeps its `aria-label` because phones have no hover | `IconTooltip` | `components/layout/icon-tooltip.tsx` |
| Status badge: Pending, Completed, Cancelled, Paid, Partial, Unpaid, Warranty, Active, Inactive. Never color a `Badge` by hand | `StatusBadge` | `components/layout/status-badge.tsx` |
| Complete, Cancel (with a reason) and Reopen buttons with their confirmation windows, for any record with the Pending, Completed, Cancelled workflow. A module wraps it with its own wording and action (`StatusButtons`, `ExpenseStatusMenu`); `completeBlocked` replaces Complete when something must happen first; `completeNote` asks for a required note in the Complete window (a mechanic's service note). `WorkflowMenu` is the same workflow as one "Workflow" dropdown (Complete, Cancel) for a page with many actions or a table row (a repair order's header, the tasks on its page); `completeBlockedReason` greys Complete out and says why; `onDelete` adds a Delete item (pending records only) that opens the record's own confirmation, so Delete lives inside the dropdown, not beside it; `compact` makes the trigger an icon-only button for a table row whose column is titled "Action" (next to a "Summary report" icon on a task row; a finished record's menu holds Reopen, or the icon is greyed out with `lockedReason` when its repair order is finished). A window that asks for a note is medium width (`sm:max-w-lg`); one that does not stays small | `WorkflowButtons`, `WorkflowMenu` | `components/layout/workflow-buttons.tsx` |
| Choose photos or PDFs: shrinks each photo in the browser (longest side 1600 px, JPEG 0.8) before anything is sent, refuses other types, shows problems under the button. It only prepares files: the parent queues them (create form) or stages them until Save (details page). Uploads go to a private Storage bucket through `lib/attachments.ts` | `AttachmentPicker` | `components/layout/attachment-picker.tsx` |
| "★ VIP" badge (yellow outline); always shows the word | `VipBadge` | `components/layout/vip-badge.tsx` |
| The "★" of a VIP customer on its own, for dropdown rows (customer choice on a repair order). Same glyph and yellow as the badge, hidden "VIP" for screen readers; pass it as `icon` (and `"VIP"` as `keywords`, so searching "vip" finds them) of a `SearchSelectField` option | `VipStar` | `components/layout/vip-badge.tsx` |
| Multi-line text field with label and error | `FieldTextarea` | `components/layout/field-text.tsx` |
| Keep a `Switch` inside a form from snapping back after a failed submit | `useResultKey` (pass as `key`) | `components/layout/use-result-key.ts` |
| Success toast + go next | `useSuccessToast` with the action's `Saved` result | `components/layout/use-success-toast.ts` |
| One-time secret (temporary password) | `TemporaryPasswordBox` | `components/layout/temporary-password-box.tsx` |
| Money and date text | `formatMoney`, `formatDate` | `lib/format.ts` |
| A chart (bars or lines) for Reports and the Dashboard: Chart.js through `react-chartjs-2`, colors from the `--chart-1…5` tokens, money on the axis and in the tooltip, legend for two or more series, a fixed-height box. Pass `ariaLabel` and show the same numbers as a table under it | `ReportChart` | `components/layout/report-chart.tsx` |
| The Reports page (`/reports`, back office only): a period filter (From month, To month; `?from=2026-01&to=2026-12`, default January to this month), then headline tiles and sections, each in its own `<Suspense>`: Monthly profit and loss (chart + table + totals), Collectibles (aging tiles + table, as of today), Per mechanic (from completed tasks), Per customer, Warranty, Expenses by category. An "Excel" button in a section's header and "Download full report" in the page header are plain links to `/reports/export/<report>?from=&to=` (a file, not a page change) | `ExcelButton` and the sections | `features/reports/components/report-sections.tsx` |
| Form field validation pieces. Every phone box uses `optionalPhone` (a Philippine mobile: 11 digits starting with 09, spaces and dashes ignored, saved as digits) with `inputMode="numeric" maxDigits={11}` (the box keeps at most 11 digits) and the helper "11 digits starting with 09, like 09171234567.". Every email box uses `optionalEmail` (any valid email format, saved in lower case).  | `text`, `optionalText`, `optionalDate`, `optionalMoney`, `optionalPhone`, `optionalEmail` | `lib/zod-fields.ts` |

## 5. Patterns

**Page routes** (every module):

| Route | Page | Notes |
|---|---|---|
| `/x` | List, the main page | Title, short description, primary "Add …" button top-right, search and filters, table. Rows load as you scroll (`LoadMore`, `?limit=`), no page numbers |
| `/x/new` | Create form | `PageBreadcrumb` (`X / Add …`), card form in sections, Cancel and Save in the footer |
| `/x/[id]/edit` | Update form | `PageBreadcrumb` (`X / <name>`), the same `<module>-form.tsx` as create, prefilled |
| `/x/[id]` | Details (Customers, Repair orders and Expenses) | `PageBreadcrumb` (`X / <name>`), read-only, tabs **Details · History**, actions in the header. Customers edit and add vehicles in a `UrlDialog` (`?edit=1`, `?vehicle=new`, `?vehicle=<id>`), so they have no `[id]/edit` page |

Status is never a form field: it changes only through the workflow buttons. Every async section has a `<Suspense>`
fallback shaped like the content (shadcn `Skeleton`); use `loading.tsx` only where the whole page waits.

**List page** (`/x`): `PageHeader` (title, one-line description, primary "Add …" button only for roles that can
add) → filter bar `ListFilters` (search `Input`, `SelectField`s, Search button, Clear link when a filter is active) → table
in a bordered rounded container (`overflow-hidden rounded-md border`, so the navy header row keeps the rounded corners) → `LoadMore`. Hide secondary columns on small screens (`hidden md:table-cell`).
Columns restricted by role (pay, margins) are not selected for other roles at all. Empty result: a dashed box
saying "No <things> match."; never an empty table.

**Create / edit form**: one `<module>-form.tsx` for both, a Client Component with `useActionState`. Sections as
`SectionCard`s (navy header band with an icon and the title), `FieldGroup`, two-column grid `sm:grid-cols-2`, required marked with a red `*`, helper text under the
field, errors under the field, a general error as `role="alert"` above the buttons. Footer: submit button (disabled
with `Spinner` while `pending`, label changes to "Saving…") and a `Cancel` outline button back to the list. The
action returns `Saved`; the form calls `useSuccessToast(state, (saved) => saved)`. Keep what the person typed after
an error (`values` in the action result), including `Switch` values: give every `Switch` in a form `key={useResultKey(state)}`, because React
resets a form after a failed submit and the switch would silently go back to its first value. Status is a `Switch` on edit only, never on create.

**Edit page with history**: `PageHeader` (name, number, destructive action on the right) → `RecordTabs`
(Details · History) → form or `RecordHistory`. Records with a real details page (Customers, Repair orders, Expenses) use the
`/x/[id]` route above instead; its History tab is the same `RecordHistory`.

**Destructive actions**: `AlertDialog` with the consequence in plain words and a destructive confirm button. Prefer
"switch off" (Active/Inactive) over delete; workflow actions such as Cancel confirm the same way, and Cancel asks for a reason; delete is a soft delete and the History keeps the record. A delete
from a record's own page is called directly from the confirm button (`startTransition` + `await action(id)`), then
`toast.success` and `router.push` in that handler: after it succeeds Next re-renders the page, which no longer has
the record (a 404), so a toast driven by form state would never show. Copy `delete-mechanic-button.tsx`.

**Charts** (Reports, Dashboard): Chart.js only, through `react-chartjs-2`, always via the one shared wrapper `ReportChart`
(`components/layout/report-chart.tsx`: bars or lines, `labels` + `series` with a `ChartColor` token, `money`, `ariaLabel`), so
every chart gets the same fonts, colors, tooltips and legend. Axes of counts show whole numbers only.
- A chart is a Client Component (`'use client'`; Chart.js draws on a `<canvas>`). The page or query loads the data on the
  server and passes plain numbers as props; the chart never fetches. Register only the Chart.js parts it uses (tree-shaking).
- Colors come from the tokens `--chart-1` … `--chart-5` (navy, amber, blue, green, grey), read with `getComputedStyle`,
  never a hex in the component. Status series use the status colors (Pending amber, Completed green, Cancelled red).
- Font Geist Sans; money on axes and tooltips through `formatMoney()`, dates through `formatDate()`.
- `responsive: true` with a fixed-height wrapper (`h-64` / `h-80`), so it fits a 390px phone; no sideways scroll.
- Accessible: the `<canvas>` has `role="img"` and an `aria-label` that states the point ("Profit by month, Jan–Dec 2026"),
  and the same numbers are reachable as text (a table beside it or below it), because a canvas is not read by screen readers.
- Inside a `SectionCard` with a title; a loading chart is a `Skeleton` of the same height in `<Suspense>`; no data shows the
  dashed "No <things> to show." box, never an empty chart.

**Feedback**: success → toast after the save (`sonner`); validation → inline under the field; failure of the whole
action → inline at the top of the form; background failure → `toast.error`. Never `alert()`.

**Loading**: every request-time section is inside `<Suspense>` with a skeleton shaped like the content. Never
block the layout on data.
**Loading icon**: anything the person clicks that takes time shows feedback at once, never a frozen screen, and there is
**exactly one loading indicator for one wait**. Three kinds, each used for one job:
1. **Full-screen loading page** (`FullScreenLoading`: navy background, logo, spinner, "Loading your workspace…"): signing in,
   opening the app, and reloading. Signing in shows this same page on top of the login form, and the signed-in shell shows it
   (`AppLoading`) until the session has loaded, so going from one to the other changes nothing on screen. Always the blue
   one: never a white or blurred overlay. The sidebar and the page then appear together, with the "Welcome back, <name>." toast.
2. **The "Loading…" pill** (`LoadingPill`): changing page inside the app. `PageLoading` (in the layout) shows it from the click on any link that changes the address, including one that only changes `?…` (opening a window with `?payment=new`, switching a tab with `?tab=history`), so a window or tab that takes a moment never looks frozen; a link inside `data-no-page-loading` (Load more) is skipped;
   `PageSkeleton` shows the same pill, in the same place, while the new page's data loads. Next changes the address as soon as the
   page's skeleton appears, so the pill must live in the skeleton too, or it would vanish while the data is still coming. Do not
   add a second spinner for the same navigation (none on the sidebar item, no top bar, none beside the skeleton shapes).
3. **Inline spinners** for one control: a submit `Button` shows a `Spinner` and is disabled (`pending`); a list filter shows it in
   `FilterSubmit` and fades the old rows (`aria-busy`); `LoadMore` shows "Loading…".

**Role-aware UI**: hide with `can(role, permission)`, enforce with `requireRole(rolesFor(permission))` in the page,
the query and the action, and let RLS be the last word. A forbidden page shows the "no access" screen.

## 6. Accessibility and responsiveness (including mobile)

- Every input has a visible `<label>`; errors link with `aria-invalid`; focus rings are never removed.
- Lists and filters work with the keyboard; dropdowns support type-ahead (Radix Select does).
- Check each new screen at 1280px wide and at 390px wide (sidebar becomes a slide-out menu).
- Do not put essential actions only in hover states.
- Buttons and links are at least 40px tall.

**Mobile responsiveness** (shop staff use phones and tablets; design mobile first, then add `sm:`/`md:`/`lg:`):

| Area | Phone (under 640px) | Wider |
|---|---|---|
| Layout | One column, content padding `p-4`, `md:p-6` | Same page, more room; never a different layout per module |
| Sidebar | Hidden; opens from the `SidebarTrigger` in the top bar as a slide-out menu, closes after a link is tapped | Fixed on the left |
| Page header | Title above, actions below (`flex-col`), then `sm:flex-row sm:justify-end` | Title left, primary button right |
| List filters | Fields stacked full width, Search and Clear below | `sm:flex-row`, search box `sm:max-w-sm` |
| Tables | Keep the name or code and the row action; hide secondary columns with `hidden md:table-cell` (or `lg:` for the least important). The `Table` already scrolls sideways (`overflow-x-auto`); never let the page itself scroll sideways | All columns |
| Forms | One column; `sm:grid-cols-2` only from 640px; footer buttons full width, stacked | Two columns, buttons in a row, `max-w-2xl` |
| Dialogs and sheets | Fit the screen with margin, content scrolls inside, footer stays reachable | Normal width |
| Details and tabs | Tabs stay one row and scroll if too long; actions move into the header's wrap | Same |

- Hidden columns must not hide information that is needed to act: if a value matters on a phone, keep it, or show
  it as a second line under the name (`text-xs text-muted-foreground`).
- Touch targets are at least 40px tall with space between them; no hover-only menus, tooltips or row actions.
- Text never gets smaller than `text-sm` for content; use `text-xs` only for codes and helper lines.
- Inputs use the right keyboard: `type="email"`, `type="tel"`, `inputMode="decimal"` for money, `inputMode="numeric"` for counts.
- Use `useIsMobile()` (`hooks/use-mobile.ts`) only when the behavior itself differs (sidebar, sheet instead of dialog);
  for sizes and visibility use Tailwind breakpoints so the server render matches.
- Test at 390px (phone), 768px (tablet) and 1280px (desktop), and with the keyboard open on a form.

## 7. Adding or changing a component

1. Look in `components/ui` and the table above first. Add a shadcn component with `npx shadcn@latest add <name>`.
2. A new shared piece goes in `components/layout` (app-wide) or `features/<module>/components` (one module). If a
   second module needs it, move it to `components/layout`.
3. It takes data and callbacks as props, knows nothing about Supabase, and has no hard-coded colors or copy.
4. Update the table in section 4 and, if it changes how a module is built, `module-checklist.md`.
5. Verify in a real browser against the local stack: a screenshot, keyboard use, a narrow screen, and each role.

## 8. Do and do not

- Do copy Mechanics' structure for a new module. Do not invent a new layout for one module.
- Do use `ListFilters` (and `FilterSubmit` as its button) for list filters. Do not use a plain `<form method="get">`: it reloads the sidebar.
- Do use `SelectField`. Do not use a native `<select>`.
- Do show a toast for every create, update and delete. Do not redirect silently.
- Do keep copy short and kind. Do not show raw errors, ids or enum values to people (use labels).
