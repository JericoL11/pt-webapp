# Checklist: adding a module

Build every module the same way. Mechanics (build step 4) is the reference module; copy its shape.

1. **Branch**: `git switch dev && git switch -c feature/<module>` (see `git.md`; features go into `dev`, never straight into `main`).
2. **Migration** (`npx supabase migration new <module>`): table + audit columns, RLS on, grants to
   `authenticated` (revoke defaults first), policies, `set_audit_columns` and `log_audit` triggers, indexes, and
   pgTAP checks in `supabase/tests/database/`. Then regenerate types.
3. **Schema** `features/<module>/<module>.schema.ts`: Zod schema for the form input; export inferred types.
4. **Queries** `features/<module>/<module>.queries.ts`: `import 'server-only'`; `list<Module>s(filters)`,
   `get<Module>(id)`; select only needed columns; exclude soft-deleted rows.
5. **Actions** `features/<module>/<module>.actions.ts`: `'use server'`; `create…`, `update…`, `delete…` (soft);
   each starts with `requireRole([...])`, `safeParse`s input, returns `ActionResult`, revalidates the list path.
   Status changes call `rpc('transition_status', …)`.
6. **Components** (follow `design-system.md`) `features/<module>/components/`: `<module>-columns.tsx`, `<module>-table.tsx`,
   `<module>-form.tsx` (one form for create and edit), `<module>-details.tsx` if it has a details page.
7. **Pages** under `app/(app)/<module>/`: `page.tsx` (list), `new/page.tsx`, `[id]/edit/page.tsx`, and
   `[id]/page.tsx` with **Details · History** tabs where the module has a details page. Data inside `<Suspense>`.
8. **Navigation**: add the item to the sidebar config with its icon, group and allowed roles.
9. **Permissions**: add the module's entries to the `can()` map in `lib/dal/permissions.ts`.
10. **Verify**: `npm run lint` and `npm run build` pass; click through as each role (Admin, Manager, Service Admin,
    Staff); confirm RLS blocks what the UI hides; check the History tab shows create/update entries.
11. **Commit** on the feature branch: `<Feature>: <what changed>`; merge into `dev` when the step is done (`dev` goes to `main` only when the user releases it).

## Shared building blocks (use these, do not rebuild them)

Mechanics (`features/mechanics`, `app/(app)/mechanics`) is the reference module. It reuses:

- `components/layout/field-text.tsx` (`FieldText`): labelled input with helper text and field error.
- `components/layout/select-field.tsx` (`SelectField`): every dropdown; never a bare `<select>`. `combobox-field.tsx` (`ComboboxField`): a searchable dropdown with an "Others" entry for a custom name. `date-field.tsx` (`DateField`): every date; never `type="date"`. `multi-select-field.tsx` (`MultiSelectField`): choose several items (chips, search). `search-select-field.tsx` (`SearchSelectField`): choose one item from a long list (search).
- `components/layout/section-card.tsx` (`SectionCard`): every titled section of a form or details page (navy header band, icon, title, header actions).
- `components/layout/page-breadcrumb.tsx` (`PageBreadcrumb`): the path above the title on every create, edit and details page.
- `components/layout/icon-tooltip.tsx` (`IconTooltip`): wrap every icon-only button so it shows a short title on hover.
- `components/layout/report-chart.tsx` (`ReportChart`): the one chart (Chart.js); pass labels, series, `ariaLabel`, and show the numbers as a table too. Reports is the reference.
- `components/layout/view-details-button.tsx` (`ViewDetailsButton`): the eye icon, first in a row's Action column, that opens the record's details page.
- `components/layout/workflow-buttons.tsx` (`WorkflowButtons`): Complete, Cancel (with a reason) and Reopen with confirmations (`canReopen={false}` where a finished record is final, as for repair orders); wrap it with the module's wording and its `changeStatus` action. `WorkflowMenu` (same file) is the same workflow as one dropdown (Complete, Cancel), used on a repair order, on each of its tasks, and on an expense and each row of a repair order's Expenses section (`ExpenseStatusMenu`), with Delete inside it (`onDelete`); `completeNote` asks for a required note (a mechanic's service note). `attachment-picker.tsx` (`AttachmentPicker`) + `lib/attachments.ts`: photos or PDFs, photos shrunk in the browser, uploaded to a private bucket (Expenses is the reference).
- `components/layout/status-badge.tsx` (`StatusBadge`): every status (Pending, Completed, Cancelled, Paid, Partial, Unpaid, Warranty, Expenses pending, Active, Inactive); never color a `Badge` by hand.
- `components/layout/load-more.tsx` (`LoadMore`): lazy loading of list rows (first 20, then 20 more as you scroll, via `?limit=`); `page-header.tsx`, `page-skeleton.tsx`: list page chrome.
- Filters on a list use `ListFilters` + `FilterSubmit` (`components/layout/list-filters.tsx`): client-side navigation, so the sidebar and layout do not reload, with a Search spinner and faded rows while loading. Never a plain `<form>`.
- `components/layout/page-loading.tsx` (`PageLoading`) and `loading-pill.tsx` (`LoadingPill`): the one "Loading…" pill while changing page, from the click until the data has loaded (`PageSkeleton` shows the same pill). `PageLoading` lives in the `(app)` layout, so modules get it without doing anything.
- `components/layout/full-screen-loading.tsx` (`FullScreenLoading`): the one blue full-screen loading page, used by sign-in and the signed-in shell.
- `features/scheduler/components/` (`TaskCard`, `MyWeek`): the task card and the Staff "my tasks today" list (Staff open `/scheduler` and see only their own week); `features/scheduler/week.ts` holds the date helpers. Overlapping tasks for one employee only warn, they are never blocked.
- `features/scheduler/components/available-mechanics.tsx` (`AvailableMechanics`): the panel beside the repair order form (back office): who is free on the order's date, a search box, a scrolling list; on a new order the ticked people get a task on the order when it is saved. Staff do not see it (they cannot see other people's tasks, so they could not know who is busy).
- `features/scheduler/components/task-calendar.tsx` (`TaskCalendar`): the Scheduler page for back office (`/scheduler`; there is no separate board), built on `@ilamy/calendar` (MIT; it ships no CSS, so `app/globals.css` has an `@source` line for it and the shadcn tokens style it). It loads only the period on screen (the database API returns at most 1000 rows a request, so `readPages` reads page by page up to 5000). The day view is wide, so it scrolls inside its own box and the page never scrolls sideways. No people rows: the employee and position filters are the per-person view.
- `components/layout/record-tabs.tsx` (`RecordTabs`): URL tabs such as `?tab=history`.
- `features/audit/record-history.tsx` (`RecordHistory`): the History tab (who created, last changed, every change; `childLabels` tags child-table rows).
- `components/layout/url-dialog.tsx` (`UrlDialog`): a modal opened by a URL parameter (`?edit=1`), used where the details page edits in a window (Customers).
- `components/layout/vip-badge.tsx` (`VipBadge`, plus `VipStar`, the lone ★ for dropdown rows) and `use-result-key.ts` (`useResultKey`): the VIP badge, and a `key` that stops a form `Switch` from snapping back after a validation error (use it on every `Switch` in a form).
- `lib/zod-fields.ts` (`text`, `optionalText`, `optionalDate`, `optionalMoney`): Zod pieces for form fields.
- `lib/format.ts` (`formatDate`, `formatMoney`): "Dec 21, 2026" and "₱1,234.50".
- `lib/search-params.ts` (`firstParam`, `limitParam`, `oneOf`, `listHref`, `LIST_PAGE_SIZE`): read filters and the row limit from `searchParams`, build list links.

Pay or other restricted columns are read in a separate query, only for roles that may see them, so they are
never sent to the browser of anyone else. Soft delete sets `deleted_at` (and `is_active = false`) behind an
`AlertDialog` confirmation; the History keeps the record's entries.
