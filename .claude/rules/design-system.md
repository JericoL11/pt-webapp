# Design system rules

How every screen looks and behaves. Mechanics (`features/mechanics`, `app/(app)/mechanics`) is the reference module; copy its
shape. Keep this file current: a new shared component or changed convention is updated here in the same commit.
The living page `/design-system` (Admin) shows these pieces with sample data: add a sample there in the same commit.
Related: `.claude/skills/shadcn/SKILL.md` (adding shadcn components), `module-checklist.md`. List tables use **TanStack Table** (v8, headless) drawn with shadcn parts through `DataTableList`;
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
  Partial orange · Unpaid red · Warranty blue · Main contact blue · In testing amber · Live green (System updates) · Expenses pending amber ("2 expenses pending", repair order row, back office only) ·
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
| Label and value on a details page | `Detail` |
| A "?" beside a label that explains a figure; opens on click or tap, closes with Escape or a click outside | `HelpInfo` |
| When a record was added: date with the 12-hour time in small text, as a "Created" column and Detail | `CreatedAt` (`formatTime`, `manilaDay`) |
| Path above the title on create/edit/details pages (last item navy semibold; none on list pages) | `PageBreadcrumb` |
| "Download Excel" for a single file, with its spinner (Reports has its own `ExportMenu`) | `DownloadButton` |
| Loading shape inside `<Suspense>` | `PageSkeleton` |
| Password box with a show/hide eye button (sign-in, changing a password). Sign-in passes `skipEyeOnTab` so Tab goes from the password to "Sign in" | `PasswordInput` |
| Dropdown (never a native `<select>`) | `SelectField` |
| Text input with label, helper, error (`inputMode="decimal"` money, `"numeric"` counts); textarea | `FieldText`, `FieldTextarea` |
| Searchable dropdown with an "Others" entry for a custom name (`onValueChange` for a form that keeps a list of rows, like a customer's contacts in `ContactsField`) | `ComboboxField` |
| Search one item in a long list (customers, vehicles); short lists use `SelectField` | `SearchSelectField` |
| Choose several (chips, search; one hidden input per value, read with `formData.getAll`) | `MultiSelectField` |
| Date (never `type="date"`); posts an ISO date | `DateField` |
| A range of dates in a filter bar: the **`daterangepicker`** npm package (v4, by Dan Grossman, MIT; no jQuery or Moment needed) wrapped as `DateRangeField`: a field that opens the package's popup with a list of quick ranges (`presets`) on the left, a two-month calendar and Cancel / Apply. Apply or a quick range sends the filter bar at once (no Show button). Posts two hidden inputs (`fromName`, `toName`). Never two dropdowns for From and To, and use this package, not another range picker, for every date range. Reports count whole months, so it snaps to them and posts months (`2026-10`). Rules for using it: see **Date range picker** in section 5 | `DateRangeField` |
| Titled section of a form or details page (navy header band, icon, title, header actions as `variant="secondary"`). Use for every section. A table inside gets a muted header row; inside a window (`UrlDialog`, `Dialog`) it drops band and border and shows a plain title | `SectionCard` |
| Every list page's table: TanStack Table (v8, MIT) drawn with shadcn `Table`, `Input`, `SelectField`, `DropdownMenu` and `Button`: a search box, sorting by column header, page numbers, rows per page and a Columns menu. Columns are `DataColumn`s: `id` (the column's name in `?sort=` for a server-paged list), `value` (sorted and searched), `cell` (React shown), `search` (extra words such as a status word, VIP, or a row's `keywords`), `numeric`, `className` (`hidden md:table-cell`), `sortable`/`hideable: false` for name and action columns. `cards` adds the status cards above it (see List page). Two ways of loading, same look: in the browser (default; `initialCard` from `?status=`, `initialSearch` from `?q=`) or on the server (`server`, see List page) | `DataTableList` (`components/layout/data-table.tsx`) |
| Filters that are not a table search (Scheduler, Reports, Transaction logs; Search spinner, fading content, no page reload; never a plain `<form>`) | `ListFilters` + `FilterSubmit` |
| Tabs in the URL (`?tab=history`) | `RecordTabs` |
| History tab (`childLabels` tags child-table rows) | `RecordHistory` (`features/audit/record-history.tsx`) |
| Window (modal) whose state is in the URL (`?edit=1`, `?vehicle=new`); closing (also a Cancel or Done link to `closeHref` inside) is instant: only the address changes, nothing is reloaded | `UrlDialog` |
| Eye icon, first in a row's Action column, opens the details page (adds `?from=<order id>` inside a repair order's sections) | `ViewDetailsButton` |
| Title on hover/focus of an icon-only button | `IconTooltip` |
| Delete with a confirmation, as a header button or a row icon (`icon`); `blocked` greys the icon and a tap says why (Brands, Vehicle types) | `DeleteRecordButton` |
| Every status (never color a `Badge` by hand) | `StatusBadge` |
| Complete / Cancel (with reason) / Reopen with confirmations; module wraps it with its wording and action. `WorkflowMenu` = same as one dropdown (repair order, tasks, expenses); options `completeBlocked`, `completeBlockedReason`, `completeNote`, `onDelete` (pending only, inside the menu), `compact` (icon-only trigger in a table row), `lockedReason`, `canReopen={false}` for final records. Windows with a note are `sm:max-w-lg` | `WorkflowButtons`, `WorkflowMenu` |
| Photos or PDFs (photos shrunk in the browser; only prepares files, parent queues or stages them; upload via `lib/attachments.ts`) | `AttachmentPicker` |
| Note written on completion (mechanic's service note, expense summary note), read-only or editable in place. Shows in a "Report summary" section and in a summary-report window opened by a clipboard icon (`TaskReportButton`, `ExpenseReportButton`; greyed with a reason until completed). Never in a table cell or the History | `ReportNoteEditor` |
| VIP badge / lone ★ for dropdown rows (pass as `icon`, `"VIP"` as `keywords`) | `VipBadge`, `VipStar` |
| Keep a form `Switch` from snapping back after an error (pass as `key`; on every `Switch`) | `useResultKey` |
| Success toast then go next | `useSuccessToast` |
| Jump to the first wrong field after a failed save (on every form; give the ref to `<form>`) | `useFocusFirstError` |
| One-time temporary password | `TemporaryPasswordBox` |
| Sign out after 30 minutes without a click, key, scroll or touch (warns 1 minute before; `proxy.ts` also refuses a session left idle while the browser was closed). Mounted once in `AppShell`, which passes `serverNow`: every time is by the server's clock, never the device's own `Date.now()` (a phone set 30 minutes ahead reloaded without end); the times are in `lib/auth/idle.ts` | `IdleTimeout` |
| The one grid every row of cards sits in: two columns on a phone, then equal columns at least 12rem wide with a 12px gap. Never a hand-written `grid` for cards | `StatGrid` | `components/layout/stat-grid.tsx` |
| One headline number: navy label, large value, grey line under it; `help` adds a "?" beside the label (not on a link or button tile), with `href` the whole tile is a link, `negative` turns the value red, `active` + `outline` give the colored fill and outline of a status card (Reports, the Dashboard, `StatusCards`) | `StatTile` | `components/layout/stat-tile.tsx` |
| "▲ 12.4% from before" for a tile's hint line: arrow and sign carry the meaning, green good and red bad (`lowerIsBetter` for a cost); one line | `TrendChange` | `components/layout/trend-change.tsx` |
| Status cards: one card per value with its count, plus "All", each with a light fill and outline in its status color. With `onSelect` the cards are buttons (list tables, through `DataTableList`'s `cards`); with `path`/`params` they are links | `StatusCards` | `components/layout/status-cards.tsx` |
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
  "Everything in one file" (one sheet per report). While the file is being made the button shows a spinner and "Preparing…" (both controls disabled), and a
  failure shows a toast: the page fetches the file itself, so never turn these back into plain download links. A report has no other Excel button, and every Excel report has its own page in the list (Repair
  orders is the client's monthly sheet: every order of the period, totals of completed ones). Files of Overall reports are named with today's date, not a period.
- **System updates** (`/admin/updates`, Admin only; `features/system-updates/`): the changes to existing features for the client walkthrough. The rows
  live in `updates.ts`: add one with each such change (the client's own words as `suggestion`), and set `releasedOn` at release.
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

**Routes** (every module): `/x` list · `/x?new=1` create window on the list · `/x/[id]` details · `/x/[id]/edit` update form (same
`<module>-form.tsx`, prefilled). Customers, Expenses, Mechanics, Employees, Brands and Vehicle types **create in a window**: the list's "Add …" button links to
`?new=1` (`scroll={false}`), the page renders the form in a `UrlDialog` only while it is open and only for roles that may add, and passes the form
a `cancelHref` back to the list. There is no `/x/new` page for them (Repair orders and Scheduler still have their own). **Saving goes to the new
record's details page** (and saving an edit returns there) through `useSuccessToast`'s `next`; never with a `router.push` in your own effect,
because Next keeps the page you left alive and the effect would run again when you return. A result that must be read first (a new employee's
one-time password) stays in the window with a **View details** button. A server-paged list keeps its place: `?new=1` is added to the current URL.
**Details pages** are read-only (`Detail` from `components/layout/detail.tsx` for label and value), tabs **Details · History**, actions in the
header (Edit, and Delete where there is one). Show the History tab only to roles that can read it. Customers, Brands and
Vehicle types have no edit page: **Edit** opens the form in a `UrlDialog` on the details page (`?edit=1`), from its header button or, for
Brands and Vehicle types, from the pencil in the list;
Customers add and edit vehicles the same way (`?vehicle=new|<id>`). Create windows aside, edit and details pages have a `PageBreadcrumb`.
Status is never a form field: it changes only through the workflow buttons.

**List page:** `PageHeader` (title, one-line description, "Add …" only for roles that can add) → the module's `<module>-table.tsx`, a Client
Component that defines its columns and renders `DataTableList`. No filter bar or status dropdown: the table's own search box (label "Search", a
placeholder saying what it looks in), sorting by header, page numbers (20 a page; 10, 20, 50 or 100) and Columns menu do the filtering.
- **Status cards stay** on every list whose records have a status (or one category that stands for it): Repair orders and Expenses (Pending,
  Completed, Cancelled), Mechanics and Employees (Active, Inactive), Users (Active, Switched off), Customers (VIP, Regular), Login requests
  (Office, Field). Pass `cards={{ of, options }}` to `DataTableList`: the cards sit above the search box, show "All" plus a count per value, the counts
  follow the words typed in the search (never the chosen card, so they add up to "All"), and a click shows only that value inside the table ("All"
  shows every row). A link that opens a list on one card passes `?status=` (the Dashboard's "/repair-orders?status=pending") to `initialCard`.
- **Two ways of loading.** Lists that stay small (Customers, Mechanics, Employees, Users, Login requests) load **in the browser**: the page's query
  returns every row the role may see (up to `LIST_MAX_ROWS`, newest first) and search, cards, sorting and pages are instant. Lists that grow every
  day (**Repair orders, Expenses**) are **paged on the server**: each search, card, sort or page goes into the URL (`?q=`, `?status=`, `?page=`,
  `?size=`, `?sort=<column id>&dir=asc|desc`), the page reads it with `<module>ListParams(searchParams)` and its `page<Module>s(params)` query reads
  only that page from a list view (`v_repair_order_list`, `v_expense_list`) plus the total and the cards' counts, and passes `paging` to the table's
  `server` prop. Back and shared links keep the place; the rows fade (`aria-busy`) while the next page loads. A list switches to server paging when it
  could pass `LIST_MAX_ROWS`: add a list view with a `search_text` column and a `page…` query, and give its sortable columns an `id`.
- **The server still decides what is sent.** RLS and role-restricted columns (pay, margins, Entered by) are unchanged: such a column is not selected
  at all for other roles and is left out of their `columns` (and its `?sort=` is ignored).
- **Search finds what a person would type**, every word typed must appear. In the browser: a status, payment or VIP word is in the cell's `value`
  or `search`; words not shown in the table (document number, a customer's vehicle plates, chassis and serial numbers, email) come from the row's
  `keywords`, built in the query. On the server: the list view's `search_text` holds all of them in lower case.
- **A link that opens a list already searched** passes `?q=`; the page hands it to `initialSearch`.
- Hide secondary columns with `className: "hidden md:table-cell"` (or `lg:`); the table scrolls sideways inside its box, the page never does.
  Style a cell's text in `cell` (`font-mono text-xs` for codes), not in `className`, which also lands on the header.
- Windows opened from a row (`?report=`, `?employee=`) are plain links with `scroll={false}`; the table keeps its page and search behind them.
- Empty: the table's own message ("No <things> yet." or `emptyText`; "No <things> match." after a search), never a blank table.

**Transaction logs** is a server-paged table too (`pageAuditLogs`, `v_audit_log_list`): action cards, search, a module dropdown and a
date range (`DateRangeField` with `unit="day"`) in `ListFilters`, and an eye icon that opens one entry's old and new values in a
`UrlDialog` (`?entry=<id>`). A server-paged page with filters of its own passes them as `paging.extra` so the table's URLs keep them.

**Card rows (Dashboard, Reports, list tables):** every row of cards is a `StatGrid` of `StatTile`s: columns of at least 12rem (never
stretched to fill the line), a 112px minimum height, a 12px gap, the same padding and type (navy label, `text-2xl` number, grey hint). A new card
row uses these two components, never its own grid, size or spacing. `StatusCards` (a card per status plus "All", a thin outline and light fill in the
status color, tokens in its `TONES`, never a hex; add a new status there) is a button per
card above every list table (through `DataTableList`); the link form (`path`/`params`) is there for a page without a table.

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
- **Days or months.** Reports count months (the default); `unit="day"` posts ISO dates and may be empty ("All dates"), as on Transaction logs.
- **It sends the form itself** when Apply is pressed (`form.requestSubmit()`), so a page with only a range has no Show button.
- **Phone:** the package stacks the quick ranges above the calendars (under 564px); check it fits 390px with no sideways scroll.

**Create/edit form:** one Client Component using `useActionState`. `SectionCard`s, `FieldGroup`, `sm:grid-cols-2`, required marked with a red
`*`, helper text and errors under the field, a general error as `role="alert"` above the buttons. Footer: submit (disabled with `Spinner`
while pending, label "Saving…") and an outline `Cancel` back to the list. The action returns `Saved`; call `useSuccessToast(state, (saved) => saved)`.
After a failed save the first wrong field scrolls into view and takes the cursor (`useFocusFirstError`); no toast or dialog for field errors. Keep typed values after an error (`values` in the result) and give every `Switch` `key={useResultKey(state)}`. Status `Switch` on edit only.

**Edit page:** breadcrumb (list → record → Edit) and the form. History and Delete live on the details page.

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
3. Inline spinners for one control: submit `Button` with `Spinner` and disabled; `FilterSubmit` and faded content (`aria-busy`).
   A browser list's search, sort and paging are instant (no request), so they show no indicator; a server-paged list fades its rows (`aria-busy`).

**Role-aware UI:** hide with `can(role, permission)`, enforce with `requireRole(rolesFor(permission))` in the page, query and action; RLS
is the last word. A forbidden page shows the "no access" screen.

**Repair order money:** expenses are added only while the order is pending (no "Add expense" button on a completed or cancelled order, the Expenses form offers only open orders, and the database refuses the rest); charges are lists of spare parts and labor, a table each side by side (`LaborTable`, **Add charges** window with a Type, `?labor=new`), a switch there (`VatSwitch`) adds 12% VAT on spare parts and labor after the discount and the discount is a percent off all charges
(**Add discount** in Payments, `?discount=1`, back office; once there is one the button reads **Change discount** and its window also has
**Remove discount**; the Charges line only shows the figure); both only while the order is pending, never leaving the total below what was paid. An
order's expense cannot be completed while there is a balance: pass `awaitingPayment` to `ExpenseStatusMenu`, which greys Complete out and says why.
Profit reads "Profit so far" while the order has pending expenses.
The **daily rate** expense is written only by the database (a mechanic's task on an order); it cannot be typed, edited or deleted, only
completed, cancelled or have its hours changed (`?hours=1` on its details page). A day is 8 hours: an order pays for its own hours, the unused
ones are a daily rate expense under shop overhead.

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
- Do use `DataTableList` for every list page's table (not a hand-built `Table` with its own filters), `ListFilters`/`FilterSubmit` for other filters (not
  `<form method="get">`, which reloads the sidebar), `SelectField` (not `<select>`), and `StatusBadge` (not a hand-colored `Badge`). Small tables inside a
  record (payments, vehicles, a repair order's expenses and tasks), the Dashboard and Reports keep the plain shadcn `Table`.
