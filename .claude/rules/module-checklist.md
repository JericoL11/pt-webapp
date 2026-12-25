# Checklist: adding a module

Build every module the same way. Mechanics (build step 4) is the reference module; copy its shape.

1. **Branch**: `git switch dev && git switch -c feature/<module>` (see `git.md`; features go into `dev`, never straight into `main`).
2. **Migration** (`npx supabase migration new <module>`): table + audit columns, RLS on, grants to `authenticated` (revoke defaults
   first), policies, `set_audit_columns` and `log_audit` triggers, indexes, and pgTAP checks in `supabase/tests/database/`. Then regenerate types.
3. **Schema** `features/<module>/<module>.schema.ts`: Zod schema for the form input; export inferred types.
4. **Queries** `<module>.queries.ts`: `import 'server-only'`; `list<Module>s(filters)`, `get<Module>(id)`; select only needed columns;
   exclude soft-deleted rows. A small list's query takes no filters: it returns every row the role may see (up to `LIST_MAX_ROWS`), each with a
   `keywords` string for words the search box should find that are not shown. A list that can grow past that is paged on the server instead
   (`page<Module>s(params)` over a list view with `search_text`; Repair orders is the reference). See List page in `design-system.md`.
5. **Actions** `<module>.actions.ts`: `'use server'`; `create…`, `update…`, `delete…` (soft). Each starts with `requireRole([...])`,
   `safeParse`s input, returns `ActionResult`, revalidates the list path. Status changes call `rpc('transition_status', …)`.
6. **Components** `features/<module>/components/` (follow `design-system.md`): `<module>-table.tsx` (a Client Component: its `DataColumn`s and `DataTableList`), `-form.tsx` (one form
   for create and edit), `-details.tsx` if it has a details page.
7. **Pages** under `app/(app)/<module>/`: `page.tsx` (list: `PageHeader`, the table and the create window `?new=1`; the table's `cards` give the status
   cards), `[id]/page.tsx` details with **Details · History** tabs, and `[id]/edit/page.tsx`. Saving goes to the details page. Data inside `<Suspense>`.
8. **Navigation**: add the item to the sidebar config with its icon, group and allowed roles.
9. **Permissions**: add the module's entries to the `can()` map in `lib/dal/permissions.ts`.
10. **Verify**: `npm run lint` and `npm run build` pass; click through as each role (Admin, Manager, Service Admin, Staff); confirm RLS blocks
    what the UI hides; check the History tab shows create/update entries.
11. **Commit** on the feature branch: `<Feature>: <what changed>`; merge into `dev` when the step is done (`dev` goes to `main` only when the
    user releases it).

## Shared building blocks

Use the ones listed in `design-system.md` section 4 (`FieldText`, `SelectField`, `DateField`, `SectionCard`, `PageBreadcrumb`,
`DataTableList`, `StatusBadge`, `WorkflowButtons`, `RecordTabs`, `RecordHistory`, `UrlDialog`, `ReportChart`, and the rest); do not
rebuild them. Zod pieces are in `lib/zod-fields.ts`, formats in `lib/format.ts`, list URL helpers in `lib/search-params.ts`.

Notes that are not in `design-system.md`:

- **Attachments:** `AttachmentPicker` + `lib/attachments.ts` upload to a private bucket; Expenses is the reference.
- **Scheduler dates:** `features/scheduler/week.ts` holds the date helpers. Overlapping tasks for one employee only warn, never block.
- **Calendar:** `TaskCalendar` uses `@ilamy/calendar` (MIT, no CSS: `app/globals.css` has an `@source` line and the shadcn tokens style it).
  The database API returns at most 1000 rows a request, so `readPages` reads page by page up to 5000. The day view scrolls inside its own
  box; the page never scrolls sideways.
- **Restricted columns:** pay and similar columns are read in a separate query, only for roles that may see them, so they never reach
  anyone else's browser.
- **Soft delete:** sets `deleted_at` (and `is_active = false`) behind an `AlertDialog` confirmation; the History keeps the record's entries.
