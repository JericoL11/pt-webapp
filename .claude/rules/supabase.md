---
paths:
  - "supabase/**"
  - "lib/supabase/**"
  - "lib/dal/**"
  - "features/**/*.queries.ts"
  - "features/**/*.actions.ts"
---

# Supabase and security rules

## Credentials

- Values live only in `.env.local` (git-ignored). Names are listed in `.env.example` — keep it value-free.
- `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`: public, used by all clients.
- `SUPABASE_SECRET_KEY`: bypasses RLS. Read only in `lib/supabase/admin.ts` (which starts with
  `import 'server-only'`), only for `auth.admin.*` (creating, banning users) and the forgot-password flow
  (`begin_password_reset` / `finish_password_reset`, `generateLink`). Never prefix it with `NEXT_PUBLIC_`.
- Email (password reset): `APP_URL`, `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, `EMAIL_FROM`, read only in
  `lib/email/` and the reset action. Gmail with an app password for now. Never log recipients, links or tokens.
- Never print, log, commit or paste env values. To check config, report only which names are set.

## Migrations (`supabase/migrations/*.sql`)

- **Develop against the local Docker stack** (`npx supabase start`): `npm run dev` (`scripts/dev.mjs`) chooses the database from the git branch: `dev` and
  every feature branch load `.env.docker.local` (Docker), only `main` uses `.env.local` (the cloud), and a non-main branch without
  `.env.docker.local` refuses to start instead of falling back to the cloud. So work and tests never touch the cloud. Apply a migration locally with `npx supabase db reset` (or `migration up`). The cloud project is the
  live one (`main`): migrations reach it only at a release, never from a feature branch or from `dev` while it is still being tested.
- Create with `npx supabase migration new <name>`; apply to the cloud project with `npx supabase db push` only after
  the user approves. Never edit a migration that has been pushed: write a new one.
- **Backup and rollback for every cloud push** (from migration `20261221062335` on):
  1. Write `supabase/rollbacks/<version>_<name>.down.sql` that undoes the migration (committed with it). Test it
     locally inside a transaction that is rolled back, so the local database keeps the new state.
  2. Right before pushing, back up the cloud: `npx supabase db dump --remote -f backups/<timestamp>-before-<version>-schema.sql`
     and the same with `--data-only` for `-data.sql`. `backups/` is git-ignored (real client data): never commit it.
  3. Then `npx supabase db push --remote --dry-run`, check the list, and push.
  To roll back: run the `.down.sql` with `npx supabase db query --remote --yes -f …`, then
  `npx supabase migration repair --status reverted <version> --remote`, revert the app code and regenerate types.
  Restoring data from `backups/` is a last resort and needs the user's go-ahead.
- The project does **not** auto-grant API access to new tables. Every new table needs, in the same migration:
  - `alter table … enable row level security;`
  - `revoke all on public.<table> from public, anon, authenticated;` first (default privileges can hand out more
    than we want), then `grant select, insert, update on public.<table> to authenticated;` (never to `anon`,
    no `delete` grant: deletes are soft deletes via `deleted_at`)
  - RLS policies for select / insert / update built on `public.is_signed_in()` (an office role: admin, manager, service_admin or
    staff; a mechanic login is NOT included), `public.is_back_office()` and
    `public.auth_role()`, each wrapped as `(select …)`. Hide soft-deleted rows from everyone but back office,
    and let only back office set `deleted_at`. Update policies also require `status = 'pending'` where the
    table has a workflow status.
  - triggers, in name order: `a_guard_status` (tables with `status`), `b_…` table rules,
    `c_set_audit_columns` (`before insert or update`), `z_log_audit` (`after insert or update or delete`,
    `execute function public.log_audit()`)
- Every business table has the audit columns `id, created_at, created_by, updated_at, updated_by, deleted_at`.
  `set_audit_columns()` fills them from the JWT; a client can never choose them.
- Views: `with (security_invoker = on)`, `revoke all … from public, anon, authenticated`, then
  `grant select on … to authenticated`. Report views also return no rows unless `is_back_office()`.
- Tests: add checks to `supabase/tests/database/` and run `npx supabase db reset` then `npx supabase test db`
  (local Docker stack, `supabase start`) before asking to push.
- Functions that must bypass RLS (`log_audit`, `transition_status`) are `security definer` with
  `set search_path = ''` and fully-qualified names.
- Demo data for looking at Reports lives in `supabase/demo/` (seed, remove, status; see its README). It is not a migration. Every row has an
  id starting `de000000-` and a visible tag, and `remove-demo-data.sql` deletes only those. Use it on the local Docker database. Never on a live
  database (real users or real client data): it would appear in their reports and it briefly blocks writes. Seeding the cloud is allowed only
  while it is still development-only, after a backup, and the demo data is removed before real data goes in.
- After schema changes: `npx supabase gen types typescript --remote > lib/supabase/database.types.ts` (use `--local`
  while testing before the push).

## Storage (files such as receipts)

- A bucket is **private** (`public = false`) with `file_size_limit` and `allowed_mime_types` set in the migration, so the bucket
  itself refuses anything else. Reference: `expense-attachments` (5 MB; JPEG, PNG, WebP, PDF).
- The first folder of a file's path is the id of the record it belongs to (`<expense id>/<random>.<ext>`), and the policies on
  `storage.objects` look that record up, so a file follows the record's rules: read what you can see, add to a pending record,
  remove (back office) from a pending one. No update policy: a file is never replaced.
- Each file also has a row in a table (`expense_attachments`) with the usual audit columns, RLS and `log_audit`, so the History shows who added and removed it.
- The browser uploads straight to the bucket as the signed-in user (RLS applies) after shrinking photos; a Server Action then
  checks the file is there and records the row. Files are shown through signed links that expire (1 hour), never public URLs.
- SQL cannot delete storage rows (`Direct deletion from storage tables is not allowed`): delete files through the Storage API. A rollback
  file that must remove a bucket runs `set local storage.allow_delete_query = 'true'` first.

## Roles and permissions

- `app_role`: `admin`, `manager`, `service_admin`, `staff` (the office roles) and `mechanic`, stored on `profiles.role`; `public.auth_role()` returns
  the caller's role, or null when the profile is inactive.
- Admin passes every policy. Only Admin creates logins and edits roles. A login is made when an office employee is registered, or later (employee edit page, mechanic edit page, or the Login requests page) with `addEmployeeLogin`. The username is prefilled from the first name and employee number (felix212) and can be edited. A mechanic or helper can have a login too, always with the Mechanic role, and an office employee never has it (`guard_profiles`). A mechanic login sees and does only its own work: read and complete its own tasks (with the service note), correct that note, read their History and its own employee record. It cannot read repair orders, customers, vehicles, payments or expenses; it gets the number and status of the orders behind its tasks through `task_order_refs()`, which returns no money. A new table or function is closed to mechanics unless it says otherwise (build on `is_signed_in()`). Admin and Service Admin manage field
  employees (mechanics, helpers) and the customer VIP flag. Staff never see reports or margins.
- `employees.account_type` is `user` (a real person) or `system` (a login for running the app, such as the Admin or a test account;
  office employees only). A system account is never scheduled: the trigger `b_guard_task_employee` refuses a task for one, and
  `b_guard_account_type` refuses switching someone to system while they have pending tasks. The Scheduler lists only users.
- Enforce three times: hide in the UI (`can()`), `requireRole()` in the action, RLS in Postgres. RLS is the one that
  must never be missing.

## Workflow and history

- Status changes go only through `rpc('transition_status', { p_entity, p_id, p_to, p_remarks })`; never update
  `status` directly. Cancel requires remarks.
- A repair order can be completed only when it is fully paid (a zero-charge order needs no payment) and has no pending expense
  (completed or cancelled ones are settled). The trigger `b_guard_complete_paid` enforces it for everyone, Staff included, and
  counts every expense of the order, not only the ones the caller can see. The same trigger also refuses completion while the order has a
  pending scheduled task (completed or cancelled ones are settled). Cancelling an order, or deleting a pending one, cancels its pending
  tasks (trigger `y_cancel_tasks`, History reason "Repair order RO-… was cancelled"). A completed or cancelled repair order can never be reopened (trigger `b_guard_no_reopen`, for everyone including Admin; the Reopen button is not shown and the action refuses). Expenses and scheduled tasks can still be reopened. Deleting an order also soft-deletes all of its expenses and all of its scheduled tasks, whatever their status (trigger `y_remove_children`); cancelling it does not touch the expenses and only cancels the pending tasks.
- Completing a scheduled task of a mechanic or helper needs a service note: `transition_status()` saves the note given with Complete in `schedule_tasks.service_note` and the trigger `b_guard_service_note` refuses a blank one for field employees (office staff may add one). A reopened task keeps its note. A completed task's note can be corrected with `update_task_service_note()` (back office or the person it is assigned to; a mechanic's note cannot be blanked; every version is logged). The History tab shows only "Service note was updated", never the text, because the page shows it in the Report summary; the Admin's Transaction logs keep the full text.
- An expense can carry an optional summary note, the same flow as a task's service note but never required: `transition_status()` saves the note given with Complete in `expenses.summary_note`, and `update_expense_summary_note()` (back office only; it may be blank) writes, corrects or clears it on a completed expense. The History shows only "Summary note was updated", never the text; a reopened expense keeps its note.
- A scheduled task or an expense of a repair order can be reopened only while the order is open (pending): the trigger `b_guard_reopen_finished_order` refuses it once the order is completed or cancelled, for everyone including Admin. Tasks and expenses without an order (overhead, simple schedules) can still be reopened.
- Hire date and daily rate are left to a later HR module: the mechanic and employee forms do not ask for them and the update actions do not touch those columns (existing values stay).
- Reports (`/reports`, Excel export) read the report views (`v_monthly_pnl`, `v_collectibles`, `v_mechanic_jobs`, `v_customer_revenue`, `v_warranty_summary`), which return no rows unless `is_back_office()`. They count completed repair orders only, by `ro_date`. `v_mechanic_jobs` is built from completed tasks of field employees on completed orders (the quotation is shared equally between the people who completed a task on the order), never from `repair_order_mechanics`.
- `audit_logs` is append-only and written only by the `log_audit()` trigger. No module inserts into it. The History
  tab reads it through `features/audit/audit.queries.ts`.

## Queries

- Select only the columns the page needs; map rows to the Zod/DTO type before returning.
- `profiles` and `employees` point at each other (`profiles.employee_id`, and `created_by`/`updated_by` to
  `profiles`), so embedding one in the other needs the FK name:
  `employee:employees!profiles_employee_id_fkey(first_name, last_name)`. Without it PostgREST returns "more than one
  relationship was found". Check the `Relationships` in `database.types.ts` before embedding.
- Always filter `deleted_at is null` unless showing deleted records on purpose.
- Handle `error` from every Supabase call: throw in queries (caught by `error.tsx`), return `{ ok: false }` in actions.
