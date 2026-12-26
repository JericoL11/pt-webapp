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

- Values live only in `.env.local` (git-ignored). Names are listed in `.env.example`; keep it value-free.
- `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`: public, used by all clients.
- `SUPABASE_SECRET_KEY` bypasses RLS. Read only in `lib/supabase/admin.ts` (starts with `import 'server-only'`), only for `auth.admin.*`
  (creating, banning users) and the forgot-password flow (`begin_password_reset` / `finish_password_reset`, `generateLink`). Never `NEXT_PUBLIC_`.
- Password-reset email: `APP_URL`, `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, `EMAIL_FROM`, read only in `lib/email/` and the
  reset action (Gmail app password for now). The link's address comes from `appUrl()` (`lib/email/app-url.ts`): Vercel's own production
  address when hosted there, else `APP_URL`. Never log recipients, links or tokens.
- Never print, log, commit or paste env values. To check config, report only which names are set.

## Migrations (`supabase/migrations/*.sql`)

- **Develop against local Docker** (`npx supabase start`). `npm run dev` (`scripts/dev.mjs`) picks the database from the git branch: `dev` and
  feature branches load `.env.docker.local`; only `main` loads `.env.local` (cloud); a non-main branch without `.env.docker.local` refuses to
  start. Apply a migration locally with `npx supabase db reset` (or `migration up`). Migrations reach the cloud (live, `main`) only at a
  release, never from a feature branch or an untested `dev`.
- Create with `npx supabase migration new <name>`. Push with `npx supabase db push` only after the user approves. Never edit a pushed
  migration; write a new one.
- **Backup and rollback for every cloud push** (from migration `20261221062335` on):
  1. Write `supabase/rollbacks/<version>_<name>.down.sql` that undoes it (committed with it). Test it locally in a transaction that is rolled back.
  2. Right before pushing, back up the cloud: `npx supabase db dump --remote -f backups/<timestamp>-before-<version>-schema.sql`, and the same
     with `--data-only` for `-data.sql`. `backups/` is git-ignored (client data): never commit it.
  3. `npx supabase db push --remote --dry-run`, check the list, then push.
  Roll back: run the `.down.sql` with `npx supabase db query --remote --yes -f …`, then `npx supabase migration repair --status reverted
  <version> --remote`, revert the app code, regenerate types. Restoring from `backups/` is a last resort and needs the user's go-ahead.
- The project does **not** auto-grant API access. Every new table needs, in the same migration:
  - `alter table … enable row level security;`
  - `revoke all on public.<table> from public, anon, authenticated;` then `grant select, insert, update … to authenticated;` (never `anon`, no
    `delete` grant: deletes are soft via `deleted_at`)
  - select/insert/update policies built on `public.is_signed_in()` (office roles only: admin, manager, service_admin, staff; NOT mechanic),
    `public.is_back_office()` and `public.auth_role()`, each wrapped as `(select …)`. Hide soft-deleted rows from all but back office; only
    back office sets `deleted_at`. Update policies also require `status = 'pending'` where the table has a workflow status.
  - triggers in name order: `a_guard_status` (tables with `status`), `b_…` table rules, `c_set_audit_columns` (`before insert or update`),
    `z_log_audit` (`after insert or update or delete`, `execute function public.log_audit()`)
- Every business table has `id, created_at, created_by, updated_at, updated_by, deleted_at`; `set_audit_columns()` fills them from the JWT.
- Views: `with (security_invoker = on)`, `revoke all … from public, anon, authenticated`, then `grant select … to authenticated`. Report
  views return no rows unless `is_back_office()`.
- Functions that bypass RLS (`log_audit`, `transition_status`) are `security definer` with `set search_path = ''` and qualified names.
- Tests: add checks to `supabase/tests/database/`; run `npx supabase db reset` then `npx supabase test db` before asking to push.
- **Demo data** (`supabase/demo/`: seed, remove, status; see its README) is not a migration. Rows have ids starting `de000000-` and a visible
  tag; `remove-demo-data.sql` deletes only those. Use it on local Docker only. Never on a database with real users or client data (it would
  show in their reports and briefly blocks writes). Seeding the cloud is allowed only while it is development-only, after a backup, and it
  is removed before real data goes in.
- After schema changes: `npx supabase gen types typescript --remote > lib/supabase/database.types.ts` (`--local` while testing before the push).

## Storage (files such as receipts)

- A bucket is **private** with `file_size_limit` and `allowed_mime_types` set in the migration. Reference: `expense-attachments` (5 MB; JPEG, PNG, WebP, PDF).
- A file's first path folder is the id of its record (`<expense id>/<random>.<ext>`); `storage.objects` policies look that record up, so a file
  follows the record's rules: read what you can see, add to a pending record, remove (back office) from a pending one. No update policy.
- Each file also has a table row (`expense_attachments`) with audit columns, RLS and `log_audit`, so the History shows who added and removed it.
- The browser uploads straight to the bucket as the signed-in user, then a Server Action checks the file exists and records the row. Show files
  through signed links that expire (1 hour), never public URLs.
- SQL cannot delete storage rows: delete files through the Storage API. A rollback that removes a bucket runs
  `set local storage.allow_delete_query = 'true'` first.

## Roles and permissions

- `app_role`: `admin`, `manager`, `service_admin`, `staff` (office) and `mechanic`, on `profiles.role`. `public.auth_role()` returns the caller's
  role, or null when the profile is inactive.
- Admin passes every policy and alone creates logins and edits roles. A login is made when an office employee is registered, or later (employee
  edit, mechanic edit, or Login requests page) with `addEmployeeLogin`; the username is prefilled (first name + employee number, e.g. felix212)
  and editable. A mechanic or helper can have a login, always with the Mechanic role; an office employee never does (`guard_profiles`).
- A mechanic login sees only its own work: reads and completes its own tasks (with the service note), corrects that note, reads its History
  and its own employee record. It cannot read repair orders, customers, vehicles, payments or expenses; it gets the number and status of the
  orders behind its tasks through `task_order_refs()` (no money). A new table or function is closed to mechanics unless it says otherwise
  (build on `is_signed_in()`).
- Admin and Service Admin manage field employees (mechanics, helpers) and the customer VIP flag. Staff never see reports or margins.
- `employees.account_type` is `user` or `system` (a login for running the app, office employees only). A system account is never scheduled:
  `b_guard_task_employee` refuses a task for one, `b_guard_account_type` refuses switching to system while pending tasks exist. The Scheduler lists only users.
- Enforce three times: hide in the UI (`can()`), `requireRole()` in the action, RLS in Postgres. RLS must never be missing.

## Workflow and history

- Status changes go only through `rpc('transition_status', { p_entity, p_id, p_to, p_remarks })`; never update `status` directly. Cancel requires remarks.
- **Repair order completion:** allowed only when fully paid (a zero-charge order needs no payment), with no pending expense and no pending
  scheduled task (completed or cancelled ones are settled). Trigger `b_guard_complete_paid` enforces it for everyone, Staff included, and counts
  every expense of the order, not only those the caller can see.
- **Repair order cancel/delete:** cancelling an order, or deleting a pending one, cancels its pending tasks (`y_cancel_tasks`, reason "Repair
  order RO-… was cancelled"). Deleting an order also soft-deletes all its expenses and tasks, whatever their status (`y_remove_children`);
  cancelling does not touch the expenses.
- **Reopen:** a completed or cancelled repair order can never be reopened (`b_guard_no_reopen`, for everyone including Admin; no Reopen button,
  the action refuses). A task or expense of an order can be reopened only while the order is pending (`b_guard_reopen_finished_order`);
  those without an order (overhead, simple schedules) can always be reopened.
- **Service note (tasks):** completing a mechanic's or helper's task needs a note: `transition_status()` saves it in
  `schedule_tasks.service_note`, and `b_guard_service_note` refuses a blank one for field employees (office staff may add one). A reopened task
  keeps its note. A completed task's note is corrected with `update_task_service_note()` (back office or the assignee; a mechanic's cannot be
  blanked; every version is logged).
- **Summary note (expenses):** optional, same flow: `transition_status()` saves it in `expenses.summary_note`; `update_expense_summary_note()`
  (back office only, may be blank) writes, corrects or clears it on a completed expense. A reopened expense keeps it.
- The History shows only "Service note was updated" / "Summary note was updated", never the text (the page shows it in Report summary; the
  Admin's Transaction logs keep the full text).
- **Daily rate** (`employees.daily_rate`, optional, mechanics and helpers): typed in the mechanic form, readable by Admin and Service Admin only. The
  column cannot be selected by a login (column grant): read it with `field_daily_rates()`, never in a `select`. A new column on `employees` needs
  its own `grant select (<column>)`. A Manager cannot read the log of employees, a Service Admin only that of field employees. It is not used in profit yet.
- Hire date, attendance and payroll are left to a later HR module: forms do not ask for them and update actions do not touch the hire date.
- **Transaction number** (`repair_orders.transaction_no`): `2026-0001`, the year the order is saved (Manila) and a count that restarts each year, given
  by `assign_transaction_no()` from `repair_order_transaction_counters`; never typed, changed or reused.
- **Overtime** is entered only as an expense (category `overtime`), by Admin and Service Admin: `save_overtime_expense()` picks the mechanic's daily rate
  and saves `rate / 8 x hours x 1.25` (`OVERTIME` in `expenses.schema.ts` shows the same sum); `b_guard_overtime` refuses any other change of the
  amount, mechanic, category, date or order. Hours and rate are pay: `expense_overtime`, readable (and its log) by Admin and Service Admin only.
  A Manager sees the mechanic and amount and may complete or cancel it. `repair_orders.mechanic_overtime` is no longer typed; saved amounts stay, and the
  report views add completed overtime expenses of the order to it and leave them out of `actual_expense`, so profit counts them once. Ordinary
  workdays only (no rest day or holiday rates).
- **Reports** (`/reports`, Excel) read the views `v_monthly_pnl`, `v_collectibles`, `v_mechanic_jobs`, `v_customer_revenue`,
  `v_warranty_summary`, which return nothing unless `is_back_office()`. They count completed repair orders only, by `ro_date`.
  `v_mechanic_jobs` comes from completed tasks of field employees on completed orders (the quotation is split equally between the people who
  completed a task on the order), never from `repair_order_mechanics`.
- `audit_logs` is append-only, written only by `log_audit()`; no module inserts into it. The History tab reads it via `features/audit/audit.queries.ts`.

## Queries

- Select only the columns the page needs; map rows to the Zod/DTO type before returning.
- `profiles` and `employees` reference each other (`profiles.employee_id`, `created_by`/`updated_by`), so embedding needs the FK name:
  `employee:employees!profiles_employee_id_fkey(first_name, last_name)`, or PostgREST errors "more than one relationship was found". Check
  `Relationships` in `database.types.ts` first.
- Always filter `deleted_at is null` unless showing deleted records on purpose.
- Reads and session checks stop after 10 seconds (`lib/supabase/time-limit.ts`), so a silent database ends in `app/error.tsx` ("Try again"),
  never an endless spinner. Saves are never cut off. A new `rpc()` that only reads goes in `READ_FUNCTIONS` there.
- Handle `error` from every Supabase call: throw in queries (caught by `error.tsx`), return `{ ok: false }` in actions.
