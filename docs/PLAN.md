# PT Cebu Fleet Service — Plan (summary)

The full developer blueprint, with diagrams, the full schema, the permissions table and a build tracker, is the shared doc
"PT Cebu fleet service app: developer blueprint". Its tabs are Overview, Architecture, Roles & auth, Workflow,
Database schema, Excel reports, Conventions and Build plan. This file only records the key decisions.

## Stack
Next.js 16 (App Router, `cacheComponents` on) · Supabase (Postgres, Auth, RLS) · shadcn/ui + Tailwind v4 · Zod ·
TanStack Table v8 (`@tanstack/react-table`, drawn with shadcn) for list tables · Chart.js (`react-chartjs-2`) for charts.

## Architecture: feature modules + server-only Data Access Layer
Not the full .NET Repository pattern. Each module:

```
features/<module>/
  <module>.schema.ts    Zod input schemas + types
  <module>.queries.ts   import 'server-only'; verifySession(); typed Supabase selects; DTOs out
  <module>.actions.ts   'use server'; requireRole(); Zod parse; insert/update/rpc(); revalidate; ActionResult
  components/           table, columns, one form (new + edit), details
lib/dal/                verifySession · requireRole · can (permissions map)
```

Rules that span rows live in Postgres:
- `v_repair_order_totals` view: totals, profit, balance
- `transition_status()` function: workflow move + history in one transaction
- triggers: `payment_status`, `set_audit_columns`, `guard_customer_vip`, `log_audit` (transaction log)
- RLS on every table

## Pages per module
| Route | Page |
|---|---|
| `/x` | List — the module's main page (search, filters, "Add" button) |
| `/x?new=1` | Create window on the list (Repair orders and Scheduler use their own `/new` page) |
| `/x/[id]/edit` | Update form — the same form component as create (Customers: edit in a modal on the details page instead) |
| `/x/[id]` | Details — Customers and Repair Orders only. Tabs: **Details** (read-only + actions) and **History** |

Status never appears on a form; it changes only through the workflow buttons.

## Transaction logs (History tab)
- Audit columns on every table (`created_by/at`, `updated_by/at`) = first and latest change only.
- `audit_logs` = every create / update / delete / status change, written by the `log_audit()` trigger on every
  table (append-only; old → new values of the changed fields; reason on cancel/reopen).
- Details pages show a **History** tab: audit-column summary + the record's full log (children included).
- Admin also has `/admin/audit-logs` across all records. `v_workflow_history` = the status-change rows.

## Customers: VIP
`customers.is_vip` (+ `vip_updated_by`, `vip_updated_at`). Only Admin and Service Admin can set it: on the create
form, in the edit modal, or with the quick switch on the details page; enforced by the `guard_customer_vip` trigger.
Everyone else sees a ★ VIP badge and a VIP filter.

## Reports and Excel export
Reports page (`/reports`; Admin, Manager and Service Admin only): a date-range picker (the `daterangepicker` package; whole months; default January to this month) with
quick ranges (This month, Last 3 months, Last 12 months, This year, Last year); headline tiles (quotation, profit, shop overhead, net profit) with
their change from the period just before. **Reports is a group in the sidebar that lists the reports; choosing one shows it on the page**, in two groups: **By period** (Profit and loss with a Chart.js chart + table, Repair orders (the client's monthly sheet), Mechanics,
Warranty, Expenses by category), which show the date range and the tiles; and **Overall** (Collectibles with aging, as of today; Customers, all time),
which do not, and say so in a one-line note. Only completed repair
orders count, by the order's date. **Per mechanic** is built from completed scheduled tasks of mechanics and helpers on completed
orders (view `v_mechanic_jobs`): an order counts for each person who completed a task on it and its quotation is shared equally
between them (the old `repair_order_mechanics` list is no longer written by the app).

Excel: "Excel" in a section and "Download full report": Monthly P&L, Repair orders, Collectibles, Expenses, or all four in one
workbook. Built with exceljs in `app/(app)/reports/export/[report]/route.ts` (401 signed out, 403 for Staff and mechanics).
Design rules: `.claude/skills/excel-reports/SKILL.md`. Reference look (fake data):
`docs/excel-report-design/report-template-sample.xlsx`.

## Dashboard
The home page (`/`; all four office roles, a mechanic login goes to the Scheduler). Headline tiles, each a link to the page behind the number:
Open repair orders (pending), Today's tasks (today in Manila, cancelled ones not counted), and, **back office only**, This month's profit
(net profit: job profit minus shop overhead, the same figure as the Reports tile) and Collectibles (total balance of completed orders
waiting for payment). Below: Today's schedule (first 8 tasks by time; Staff see only their own, "My tasks today") and Open repair orders
(first 8, with "expenses pending" for back office); back office also gets Collectibles (the five longest-waiting balances) and Profit by
month (last six months, Chart.js chart plus a table). Staff never get a money figure. No database change: it reads `schedule_tasks`,
`repair_orders`, `v_monthly_pnl` and `v_collectibles`. Code: `features/dashboard/`.
The header greets by the time of day and offers Add repair order, Add expense and Add task; back office also gets a Needs attention card (orders
unpaid after 90 days, open orders with pending expenses, tasks still to do). Its links to Reports open the matching tab and period.

## List pages: TanStack Table
Every list page (Repair orders, Customers, Mechanics, Expenses, Employees, Users, Login requests) is one `DataTableList`: TanStack Table (v8)
drawn with shadcn parts. A search box, sorting by any column, page numbers with rows per page, and a Columns menu to hide columns. The status cards
(All plus a count per status) stay above the table: their counts follow the search, and a click shows only that status.
- Small lists (Customers, Mechanics, Employees, Users, Login requests) load every row the role may see (up to 500) and work in the browser.
- Repair orders and Expenses are paged on the server: search, card, sort and page are in the URL, and the page reads only those rows from the
  views `v_repair_order_list` and `v_expense_list`, so there is no limit on how many records exist.
Code: `components/layout/data-table.tsx` (`DataTableList`). Transaction logs keeps its timeline and action cards.

## Branches and environments
- `main` is live: the cloud database and the live app. `dev` is development. Every feature branch starts from `dev` and is merged into
  `dev`; `dev` is merged into `main` only when the user says it is good (a release). Nothing goes straight into `main`.
- Development runs against the local Docker database (`npx supabase start`): `npm run dev` follows the git branch: `dev` and feature branches use Docker (`.env.docker.local`), `main` uses the cloud (`.env.local`). The cloud
  project receives migrations only at a release, after a backup. Demo data for looking at Reports: `supabase/demo/`.

## Roles
| Role | Can do |
|---|---|
| admin | Everything. Only Admin registers office employees, creates logins (Admin, Manager, Service Admin, Staff) and manages users & roles |
| manager | Full operations + reports; no user accounts, no mechanics |
| service_admin | Add / edit mechanics and helpers (field employees; they may get a Mechanic login); sets customer VIP; full workshop operations + reports |
| staff | Data entry, own schedule; no reports |
| mechanic | Login of a mechanic or helper only: their own tasks (complete with a service note, correct the note). No repair orders, customers, payments or expenses; home is `/scheduler` |

Admin-only pages: `/admin/employees?new=1` (employee registration + login), `/admin/employees` (office staff and mechanics
in one list, Type filter), `/admin/users`, `/admin/login-requests` (active employees without a login, each with Add login).
Every phone number must be a Philippine mobile of 11 digits starting with 09 (employees, mechanics and customers); an email can be any address in a valid format.
A login can be added later from an employee's edit page. Mechanics and helpers get a Mechanic login only; the username is
suggested from first name + number (e.g. `felix212`) and can be changed before saving. Forms do not ask for hire date.
The mechanic form has an optional daily rate that only Admin and Service Admin can see; attendance and payroll are a later HR module.
Overtime is entered as an expense: pick the mechanic and hours, and the amount is daily rate / 8 x hours x 1.25.

## Logins and user settings
- Sign in with a **username** + password. `profiles.username` is unique (case-insensitive) and cannot be changed.
  Supabase Auth needs an email, so each login gets a hidden one: `<username>@users.ptcebu.local`
  (`lib/auth/username.ts`). Nobody types or sees it; `employees.email` stays the real contact email.
- **First Admin**: after `npx supabase db push`, run `npm run create-admin` once (reads `ADMIN_USERNAME` /
  `ADMIN_PASSWORD` from `.env.local`; default username `Admin`). It calls `bootstrap_admin()`, which refuses once an
  Admin exists. Then delete `ADMIN_PASSWORD` from `.env.local` and change the password in the app.
- **`/settings`** (every role, built in step 2 Authentication), opened from the user menu at the bottom of the sidebar:
  - **My info**: read-only name, employee no., job title, role, username, phone, email (edits go through Admin).
  - **Change password**: current password, new password, confirm. The action re-checks the current password
    (sign in again), then `auth.updateUser({ password })`. Minimum 8 characters.
Mechanics page `/mechanics`: add / edit by Admin and Service Admin; Manager and Staff view only.

## Workflow
pending → completed | cancelled; for expenses and tasks completed/cancelled → pending (reopen). A completed or cancelled repair order is final and cannot be reopened. Cancel and reopen are for Admin, Manager
and Service Admin, and a cancel needs a reason. Applies to repair orders, expenses and schedule tasks.

- A repair order cannot be completed while it has a pending task. Cancelling it cancels its pending tasks; deleting it
  soft-deletes its expenses and tasks.
- A task or expense of a finished (completed or cancelled) repair order cannot be reopened, by anyone
  (`b_guard_reopen_finished_order`). Tasks and expenses without an order can still be reopened.
- A mechanic's or helper's task needs a **service note** to be completed (`schedule_tasks.service_note`); office staff
  may add one. It can be corrected after completion with `update_task_service_note()`. The completed tasks' notes form
  the order's **mechanics' report** (clipboard icon on the Repair orders list, "Report summary" on a task's page).
- An expense can carry an optional **summary note** given with Complete (`expenses.summary_note`), corrected with
  `update_expense_summary_note()` (back office only).
- On a repair order, Complete and Cancel live in one **Workflow** dropdown (header and each task row), with Delete inside it.

## Scheduler
`/scheduler` is a calendar (day, week, month, year; `@ilamy/calendar`); there is no board. Staff see only their own
"My tasks today". A task is for a repair order (mechanics and helpers only) or a simple schedule or appointment (anyone
free that day). Overlaps only warn. The Add repair order page shows the free mechanics and can schedule ticked ones.
`employees.account_type` = `user` | `system`; system accounts are never scheduled.

## Local vs cloud database
Two databases, two jobs:
- **Cloud (Supabase project pt-cebu-service):** the real data. The app (`.env.local`) uses it: logins, employees,
  customers, orders.
- **Local (Docker, `supabase start`):** a throwaway copy on a developer's laptop, only for testing migrations and the
  pgTAP checks in `supabase/tests/database/`. The tests insert fake rows and `db reset` wipes everything, so they run
  here and **never on the cloud**.

Order for a database change:
1. Write the migration, then `npx supabase db reset` and `npx supabase test db` on the local stack. All must pass.
2. Back up the cloud (dump to `backups/`) and write a tested `.down.sql` rollback.
3. `npx supabase db push --remote --dry-run`; read the "Target:" line and the list of changes.
4. `npx supabase db push --remote`, then `npx supabase gen types typescript --remote`.

The CLI targets local unless told `--remote`. Passing tests prove the database rules work; they do not replace
clicking through the app as each role.

## Build steps (one commit each, named after the feature)
0 Project setup · 1 Database schema · 2 Authentication (login, sign out, /settings) · 3 Employee registration · 4 Mechanics · 5 Customers and Fleet ·
6 Repair Orders · 7 Expenses · 8 Scheduler · 9 Reports (with Excel export) · 10 Dashboard · 11 Excel data import

## Vehicle brands

Vehicles > Brands (`/vehicles/brands`, Admin, Manager and Service Admin) is the shop's list of truck and equipment brands. A vehicle chooses
one (optional) and has its own Model field. Brands are switched off, never deleted; renaming one renames it on every vehicle.
