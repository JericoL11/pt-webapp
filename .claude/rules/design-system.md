# Design system rules

How every screen looks and behaves. Mechanics (`features/mechanics`, `app/(app)/mechanics`) is the reference module; copy its
shape. Keep this file current: a new shared component or changed convention is updated here in the same commit.
Related: `.claude/skills/shadcn/SKILL.md` (adding shadcn components), `module-checklist.md`. Tables use TanStack Table;
charts use **Chart.js** only (never Recharts or shadcn charts).

## 1. Principles

1. Consistent before clever: one list pattern, one form pattern, one way to confirm, one way to say "saved".
2. Compose, do not copy: build from `components/ui` and the shared pieces in section 4. Copied markup belongs in a shared component.
3. Plain words for shop staff: short sentences, no jargon, no database terms, no raw errors, ids or enum values.
4. Never rely on color alone: status shows its word; acting icons have `aria-label`.
5. The server decides: the UI hides with `can()`, but `requireRole()` and RLS enforce.

## 2. Foundations (tokens in `app/globals.css`; never a hex in a component)

- **Colors:** brand navy `bg-primary`/`text-primary` (buttons, links, focus ring, active tab). Amber accent (`sidebar-primary`, `chart-2`):
  sidebar active bar, one highlight per screen at most. Sidebar navy `bg-sidebar`: the app navigation and the header band of a window
  (`UrlDialog`), of every section (`SectionCard`) and of every table (set once in `TableHeader`). Surfaces `bg-background`, `bg-card`,
  `bg-muted`. Text `text-foreground`, `text-muted-foreground`. Danger `text-destructive`/`variant="destructive"` for delete and errors only.
- **Type:** Geist Sans; Geist Mono (`font-mono text-xs`) only for codes (`MEC-0001`, `EMP-0001`). Page title `text-2xl font-semibold
  tracking-tight` (via `PageHeader`); section title `text-base font-semibold`; helper text `text-sm text-muted-foreground`. Labels of form
  fields and details values are `text-sm font-semibold text-primary`, set once in `FieldLabel` and each page's `Detail`; never restyle by hand.
- **Spacing:** theme radius (`rounded-md`/`rounded-lg`). `space-y-6` between page sections, `space-y-4` inside, `gap-5` between fields,
  `gap-2` between buttons. Forms `max-w-2xl`, never centered on a wide page; tables use the full width.
- **Icons:** `lucide-react` only; icon-only buttons need `aria-label`. **Dark mode:** light only, no hand-written `dark:`.
- **Sidebar:** collapsible groups (Operations, Finance, Reports, Administration), count badges, amber bar on the active item; groups and
  items filtered by `can()`. An item can carry a small caption (`section`) above it; Reports uses it for "By period" and "Overall", and its items
  are matched on `?tab=` as well as the path.
- **Status colors** (same in the app and Excel): Pending amber · Completed green · Cancelled red · Active green · Inactive grey · Paid green ·
  Partial orange · Unpaid red · Warranty blue · Expenses pending amber ("2 expenses pending", repair order row, back office only) ·
  VIP "★ VIP" yellow outline (lone yellow ★ in dropdown rows). Always show the word.

## 3. Language and formats

- Sentence case ("Add mechanic"). Buttons start with a verb: Add, Save changes, Delete, Cancel, Search, Clear. Main page action is
  "Add <thing>"; the form's submit repeats it.
- `formatMoney()` → `₱1,234.50` (right-aligned, `text-right tabular-nums`); `formatDate()` → `Dec 21, 2026`; event times in Asia/Manila;
  missing values `—`, never "null".
- Toasts: `"<Name> was added."`, `"<Name> was updated."`, `"The <thing> was deleted."`. Errors say what to do: "The mechanic could not be saved. Try again."

## 4. Shared building blocks (use these; add a line when you create one)

All in `components/layout/` unless a path is given. Read the file for props.

| Need | Use |
|---|---|
| Page title row + actions | `PageHeader` |
| Path above the title on create/edit/details pages (last item navy semibold; none on list pages) | `PageBreadcrumb` |
| Loading shape inside `<Suspense>` | `PageSkeleton` |
| Dropdown (never a native `<select>`) | `SelectField` |
| Text input with label, helper, error (`inputMode="decimal"` money, `"numeric"` counts); textarea | `FieldText`, `FieldTextarea` |
| Searchable dropdown with an "Others" entry for a custom name | `ComboboxField` |
| Search one item in a long list (customers, vehicles); short lists use `SelectField` | `SearchSelectField` |
| Choose several (chips, search; one hidden input per value, read with `formData.getAll`) | `MultiSelectField` |
| Date (never `type="date"`); posts an ISO date | `DateField` |
| A range of dates in a filter bar: the **`daterangepicker`** npm package (v4, by Dan Grossman, MIT; no jQuery or Moment needed) wrapped as `DateRangeField`: a field that opens the package's popup with a list of quick ranges (`presets`) on the left, a two-month calendar and Cancel / Apply. Apply or a quick range sends the filter bar at once (no Show button). Posts two hidden inputs (`fromName`, `toName`). Never two dropdowns for From and To, and use this package, not another range picker, for every date range. Reports count whole months, so it snaps to them and posts months (`2026-10`). Rules for using it: see **Date range picker** in section 5 | `DateRangeField` |
| Titled section of a form or details page (navy header band, icon, title, header actions as `variant="secondary"`). Use for every section. A table inside gets a muted header row; inside a window (`UrlDialog`, `Dialog`) it drops band and border and shows a plain title | `SectionCard` |
| List filters (Search spinner, fading rows, no page reload; never a plain `<form>`) | `ListFilters` + `FilterSubmit` |
| Rows loading as you scroll via `?limit=` | `LoadMore` + `limitParam`, `listHref` (`lib/search-params.ts`) |
| Tabs in the URL (`?tab=history`) | `RecordTabs` |
| History tab (`childLabels` tags child-table rows) | `RecordHistory` (`features/audit/record-history.tsx`) |
| Window (modal) whose state is in the URL (`?edit=1`, `?vehicle=new`); closing shows the Loading pill | `UrlDialog` |
| Eye icon, first in a row's Action column, opens the details page (adds `?from=<order id>` inside a repair order's sections) | `ViewDetailsButton` |
| Title on hover/focus of an icon-only button | `IconTooltip` |
| Every status (never color a `Badge` by hand) | `StatusBadge` |
| Complete / Cancel (with reason) / Reopen with confirmations; module wraps it with its wording and action. `WorkflowMenu` = same as one dropdown (repair order, tasks, expenses); options `completeBlocked`, `completeBlockedReason`, `completeNote`, `onDelete` (pending only, inside the menu), `compact` (icon-only trigger in a table row), `lockedReason`, `canReopen={false}` for final records. Windows with a note are `sm:max-w-lg` | `WorkflowButtons`, `WorkflowMenu` |
| Photos or PDFs (photos shrunk in the browser; only prepares files, parent queues or stages them; upload via `lib/attachments.ts`) | `AttachmentPicker` |
| Note written on completion (mechanic's service note, expense summary note), read-only or editable in place. Shows in a "Report summary" section and in a summary-report window opened by a clipboard icon (`TaskReportButton`, `ExpenseReportButton`; greyed with a reason until completed). Never in a table cell or the History | `ReportNoteEditor` |
| VIP badge / lone ★ for dropdown rows (pass as `icon`, `"VIP"` as `keywords`) | `VipBadge`, `VipStar` |
| Keep a form `Switch` from snapping back after an error (pass as `key`; on every `Switch`) | `useResultKey` |
| Success toast then go next | `useSuccessToast` |
| One-time temporary password | `TemporaryPasswordBox` |
| The one grid every row of cards sits in: two columns on a phone, then equal columns at least 12rem wide with a 12px gap. Never a hand-written `grid` for cards | `StatGrid` | `components/layout/stat-grid.tsx` |
| One headline number: navy label, large value, grey line under it; with `href` the whole tile is a link, `negative` turns the value red, `active` + `outline` give the colored fill and outline of a status card (Reports, the Dashboard, `StatusCards`) | `StatTile` | `components/layout/stat-tile.tsx` |
| "▲ 12.4% from before" for a tile's hint line: arrow and sign carry the meaning, green good and red bad (`lowerIsBetter` for a cost); one line | `TrendChange` | `components/layout/trend-change.tsx` |
| The status cards above a list (see List page): one card per status with its count, plus "All", each with an outline in its status color; they follow the list's other filters, and a click applies that status. They replace the status dropdown | `StatusCards` | `components/layout/status-cards.tsx` |
| Chart for Reports and Dashboard (see Charts) | `ReportChart` |
| Loading: pill, full-screen page | `PageLoading`, `LoadingPill`, `FullScreenLoading` (see Loading) |
| Money, dates | `formatMoney`, `formatDate` (`lib/format.ts`) |
| Zod field pieces: `text`, `optionalText`, `optionalDate`, `optionalMoney`, `optionalPhone` (PH mobile: 11 digits starting 09, saved as digits; box `inputMode="numeric" maxDigits={11}`, helper "11 digits starting with 09, like 09171234567."), `optionalEmail` (saved lower case) | `lib/zod-fields.ts` |

**Feature-specific pieces** (in `features/<module>/components/`):

- **Scheduler, task page source, `AvailableMechanics`:** see `scheduler.md` (loads when you work on those files).
- **Login requests** (`/admin/login-requests`, Admin only; `LoginRequestsTable`, `AddLoginWindow` in `features/employees/components/`):
  active office employees with no login, each with an Add login window (`?employee=<id>`) that shows the one-time password.
- **`OrderReport`** (`features/scheduler/components/order-report.tsx`): clipboard icon in the Repair orders Action column (back office),
  on a completed order opens a window (`?report=<order id>`) with each completed task's mechanic, title and service note.
- **Reports** (`/reports`, back office; `features/reports/components/report-sections.tsx`): **Reports is its own group in the sidebar** (closed until opened,
  open while a report is on screen), listing the reports under two captions: **By period** (Profit and loss, Repair orders, Mechanics, Warranty, Expenses) and
  **Overall** (Collectibles, Customers). Choosing one opens `/reports?tab=<report>` (Profit and loss has no `tab`) and the page shows only that report,
  its name as the page title, in its own `<Suspense>`. There is no tab bar on the page: the sidebar is the one selector. The By period reports show the
  `DateRangeField` (`?from=2026-01&to=2026-12`, default January to this month; its popup lists the quick ranges) and four `StatTile`s (total quotation,
  profit, shop overhead, net profit) each with its change from the period just before ("▲ 12.4% from before"); the sidebar links keep the chosen months
  when you open another report. An Overall report shows neither but a one-line "Not tied to a date range" note (Collectibles: as of today; Customers:
  all time), so nobody wonders what a date range would do there. **Rule for any page with a date range:** controls that only some reports obey are shown
  only with those reports. **Downloading has one control:** the header's **Download Excel** button
  (`ExportMenu`) downloads, in one click, the report that is on screen (same months; on Collectibles the same aging group), and its small arrow offers
  "Everything in one file" (one sheet per report). A report has no other Excel button, and every Excel report has its own page in the list (Repair
  orders is the client's monthly sheet: every order of the period, totals of completed ones). Files of Overall reports are named with today's date, not a period.
- **Dashboard** (`/`, all office roles; a mechanic is sent to `/scheduler`; `features/dashboard/components/dashboard-content.tsx`): a greeting by the
  time of day in Manila ("Good evening, Claude") with the date, and the day's quick actions in the header for the roles that may do them (Add repair
  order, Add expense, Add task); a `StatGrid` of `StatTile`s (Open repair orders, Today's tasks, and for back office This month's profit = net profit
  with `TrendChange` from last month, and Collectibles); for back office a **Needs attention** card (orders unpaid after 90 days, open orders with
  pending expenses, tasks still to do today; each line opens the page where it is dealt with, or "All clear"); then Today's schedule (`TaskCard`s;
  Staff see only their own, titled "My tasks today") beside Open repair orders (first 8), and for back office Collectibles (the five longest-waiting)
  beside Profit by month (`ReportChart`, last six months, table under it). Staff get no money figure and no attention card. One `<Suspense>` with a
  skeleton. Its tables keep to three narrow columns so nothing scrolls sideways on a phone.
  **Every link from the Dashboard to Reports opens the tab and period it shows:** the profit tile goes to `/reports?from=<this month>&to=<this month>`,
  Profit by month to its six months (`?from=…&to=…`), and the Collectibles tile, section and attention line to `?tab=collectibles`. A new
  Dashboard card that points at a report does the same; never a bare `/reports`.

## 5. Patterns

**Routes** (every module): `/x` list · `/x/new` create form · `/x/[id]/edit` update form (same `<module>-form.tsx`, prefilled) ·
`/x/[id]` details (Customers, Repair orders, Expenses): read-only, tabs **Details · History**, actions in the header. Customers edit and
add vehicles in a `UrlDialog` (`?edit=1`, `?vehicle=new|<id>`), so they have no edit page. Create/edit/details have a `PageBreadcrumb`.
Status is never a form field: it changes only through the workflow buttons.

**List page:** `PageHeader` (title, one-line description, "Add …" only for roles that can add) → `ListFilters` (search `Input`,
`SelectField`s, Search, Clear link when filtered) → **`StatusCards`** (when the module has a status) → table in `overflow-hidden rounded-md border` → `LoadMore`. No page numbers. Hide secondary
columns with `hidden md:table-cell`. Role-restricted columns (pay, margins) are not selected at all for other roles. Empty result: a dashed
box "No <things> match.", never an empty table.

**Status cards (every list whose records have a status):** `StatusCards` sits inside `ListFilters`, between the filter bar and the table, so it fades
with the rows while loading. One card per status (Pending, Completed, Cancelled; Active, Inactive; VIP, Regular) with its count, preceded by an
"All" card whose number is the sum of the others.
- **They follow the filters.** The query counts the rows that match the search and every filter EXCEPT the status one (`countBy(...)` from
  `lib/search-params.ts`, taken just before the status filter is applied) and returns `counts`; so searching or narrowing changes the numbers,
  and they always add up to "All". Do not count the cut-down page (the first 20 rows) or the filtered-by-status rows.
- **They are the status filter.** Each card is a link that sets `?status=` (or `?vip=` on Customers) and keeps the other filters; the current card
  has a thicker outline (`aria-current`), "All" clears it. So the list has **no status dropdown**: keep the status in a hidden input in the filter bar
  (`<input type="hidden" name="status" value={status ?? ""} />`), otherwise pressing Search would drop it.
- **Uniform everywhere.** Every row of cards on every page (Dashboard, Reports, each list's status cards) is a `StatGrid` of `StatTile`s: the same
  width (columns of at least 12rem, never stretched to fill the line), the same 112px minimum height, the same 12px gap, the same padding and type
  (navy label, `text-2xl` number, grey hint). Status cards sit at the same place on every list: directly under the filter bar, above the table. A
  new card row uses these two components, never its own grid, size or spacing. Every list that has a status (or one category filter that stands
  for it: Customers VIP, Login requests type, Transaction logs action) has status cards; lists with none (Reports, the Scheduler) do not.
- **A thin outline and a light fill in the status color** (the word and number stay in the normal text colors), the same colors as `StatusBadge`: All
  navy tint (`primary`) · Pending amber · Completed, Paid, Active green · Cancelled, Unpaid red · Partial orange · Warranty blue · Inactive and
  Regular grey · VIP yellow. The fill is the pale status token (`bg-status-…`), the line is the strong `-foreground` token at 40% so it stays a
  hairline; the current card gets the full-strength line plus a 1px ring, never a thick border. They are tokens in `StatusCards` (`TONES`), never
  a hex; add a new status there. A card always shows its word, so color is never the only cue.
- Other filters (payment, category, position, role, type) stay as `SelectField`s. Lists that have no status (Audit logs, Login requests, Reports, the
  Scheduler calendar) have no cards. Role-restricted statuses or counts follow the same rule as columns: count only what the role may see.

**Date range picker:** every date range is `DateRangeField` (`components/layout/date-range-field.tsx`), which wraps the `daterangepicker` npm package.
- **Client only.** The package reads `document`, so it is loaded with a dynamic `import()` inside an effect and removed (`picker.remove()`) when the field goes away.
  Give the field a `key` of its current range so it starts over after the page moves. Its stylesheet is imported in the component
  (`daterangepicker/daterangepicker.css`).
- **Themed with tokens, not hexes.** The package ships its own colors; they are overridden once in `app/globals.css` (search "daterangepicker") with
  `--primary`, `--muted`, `--border`, `--popover`. Each selector there starts with `body` because the package's stylesheet loads after ours. Do not
  restyle it per page.
- **Quick ranges live in the popup** (This month, Last 3 months, ...), not as a row of pills beside it. The page passes them as `presets`.
- **Snap to the unit the report counts.** Reports use whole months, so the picker turns any chosen days into whole months before it posts them
  and shows "Oct 2026 – Dec 2026"; `min` and `max` bound it and the range is at most 36 months.
- **It sends the form itself** when Apply is pressed (`form.requestSubmit()`), so a page with only a range has no Show button.
- **Phone:** the package stacks the quick ranges above the calendars (under 564px); check it fits 390px with no sideways scroll.

**Create/edit form:** one Client Component using `useActionState`. `SectionCard`s, `FieldGroup`, `sm:grid-cols-2`, required marked with a red
`*`, helper text and errors under the field, a general error as `role="alert"` above the buttons. Footer: submit (disabled with `Spinner`
while pending, label "Saving…") and an outline `Cancel` back to the list. The action returns `Saved`; call `useSuccessToast(state, (saved) => saved)`.
Keep typed values after an error (`values` in the result) and give every `Switch` `key={useResultKey(state)}`. Status `Switch` on edit only.

**Edit page with history** (a record without a details page): `PageHeader` (name, number, destructive action right) → `RecordTabs`
(Details · History) → form or `RecordHistory`.

**Destructive actions:** `AlertDialog` with the consequence in plain words and a destructive confirm. Prefer Active/Inactive over delete;
delete is soft and the History keeps the record; Cancel asks for a reason. From a record's own page call the action directly from the confirm
button (`startTransition` + `await action(id)`), then `toast.success` and `router.push` in that handler (the page 404s after success, so a
form-state toast would never show). Copy `delete-mechanic-button.tsx`.

**Charts:** Chart.js via `react-chartjs-2`, only through `ReportChart` (bars or lines, `labels` + `series` with a `ChartColor` token, `money`,
`ariaLabel`). Client Component; the page loads data on the server and passes numbers (the chart never fetches); register only the parts used.
Colors from `--chart-1…5` via `getComputedStyle` (status series use status colors); Geist Sans; money via `formatMoney()`, dates via
`formatDate()`; whole numbers on count axes. `responsive: true` in a fixed-height box (`h-64`/`h-80`) that fits 390px. `<canvas role="img">` with
an `aria-label` that states the point, plus the same numbers as a table. Put it in a titled `SectionCard`; loading is a same-height `Skeleton` in
`<Suspense>`; no data shows a dashed "No <things> to show." box.

**Feedback:** success → `sonner` toast after save; validation → inline under the field; whole-action failure → inline at the top of the
form; background failure → `toast.error`. Never `alert()`. Show a toast for every create, update and delete; never redirect silently.

**Loading:** every request-time section is in `<Suspense>` with a skeleton shaped like the content; never block the layout on data. Anything
clickable that takes time shows feedback at once, with **exactly one indicator per wait**:
1. `FullScreenLoading` (navy, logo, spinner, "Loading your workspace…"): signing in, opening the app, reloading. Always the blue one, never
   a white or blurred overlay. Sign-in shows it over the login form and `AppLoading` keeps it until the session has loaded.
2. `LoadingPill`: changing page inside the app. `PageLoading` (in the layout) shows it from the click on any link that changes the address,
   including `?…`-only changes (`?payment=new`, `?tab=history`); links inside `data-no-page-loading` (Load more) are skipped. `PageSkeleton`
   shows the same pill while the data loads. Add no second spinner (none on the sidebar item, no top bar, none beside skeletons).
3. Inline spinners for one control: submit `Button` with `Spinner` and disabled; `FilterSubmit` and faded rows (`aria-busy`); `LoadMore` "Loading…".

**Role-aware UI:** hide with `can(role, permission)`, enforce with `requireRole(rolesFor(permission))` in the page, query and action; RLS
is the last word. A forbidden page shows the "no access" screen.

## 6. Accessibility and responsiveness

- Every input has a visible `<label>`; errors use `aria-invalid`; never remove focus rings. Lists, filters and dropdowns work with the keyboard.
- Design mobile first (`sm:`/`md:`/`lg:`); check each screen at 390px, 768px and 1280px, and with the keyboard open on a form.
- Buttons and links at least 40px tall with space between; no hover-only actions, menus or tooltips; content text never below `text-sm`
  (`text-xs` only for codes and helper lines).
- Inputs use the right keyboard: `type="email"`, `type="tel"`, `inputMode="decimal"` (money), `inputMode="numeric"` (counts).

| Area | Phone (under 640px) | Wider |
|---|---|---|
| Layout | One column, `p-4`, `md:p-6`; never a different layout per module | Same page, more room |
| Sidebar | Hidden; slide-out from `SidebarTrigger`, closes after a link tap | Fixed left |
| Page header | Title above, actions below (`flex-col`) | `sm:flex-row sm:justify-end` |
| List filters | Stacked full width | `sm:flex-row`, search box `sm:max-w-sm` |
| Tables | Keep name/code and row action; hide secondary columns (`hidden md:table-cell`, or `lg:`); the table scrolls sideways itself, the page never does | All columns |
| Forms | One column, footer buttons full width and stacked | `sm:grid-cols-2`, buttons in a row, `max-w-2xl` |
| Dialogs, sheets | Fit with margin, content scrolls inside, footer reachable | Normal width |
| Details, tabs | Tabs stay one row and scroll; actions wrap in the header | Same |

A hidden column must not hide information needed to act: keep it, or show it as a second line under the name (`text-xs text-muted-foreground`).
Use `useIsMobile()` only when behavior differs (sidebar, sheet vs dialog); for sizes and visibility use Tailwind breakpoints.

## 7. Adding or changing a component

1. Look in `components/ui` and section 4 first. Add shadcn components with `npx shadcn@latest add <name>`.
2. A new shared piece goes in `components/layout` (app-wide) or `features/<module>/components` (one module); if a second module needs
   it, move it to `components/layout`. It takes data and callbacks as props, knows nothing about Supabase, has no hard-coded colors or copy.
3. Update section 4 and, if it changes how a module is built, `module-checklist.md`.
4. Verify in a real browser against the local stack: screenshot, keyboard, narrow screen, each role.

## 8. Do and do not

- Do copy Mechanics' structure; do not invent a layout for one module.
- Do use `ListFilters`/`FilterSubmit` (not `<form method="get">`, which reloads the sidebar), `SelectField` (not `<select>`), and `StatusBadge` (not a hand-colored `Badge`).
