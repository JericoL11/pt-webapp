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
  `import 'server-only'`), only for `auth.admin.*` (creating, banning users). Never prefix it with `NEXT_PUBLIC_`.
- Never print, log, commit or paste env values. To check config, report only which names are set.

## Migrations (`supabase/migrations/*.sql`)

- Create with `npx supabase migration new <name>`; apply to the cloud project with `npx supabase db push` only after
  the user approves. Never edit a migration that has been pushed: write a new one.
- The project does **not** auto-grant API access to new tables. Every new table needs, in the same migration:
  - `alter table … enable row level security;`
  - explicit grants: `grant select, insert, update on public.<table> to authenticated;` (never to `anon`,
    no `delete` grant: deletes are soft deletes via `deleted_at`)
  - RLS policies for select / insert / update using `public.auth_role()`
  - `create trigger … after insert or update or delete … execute function public.log_audit();`
  - `create trigger … before update … execute function public.set_updated_at();`
- Every business table has the audit columns `created_at, created_by, updated_at, updated_by, deleted_at`.
- Views: `with (security_invoker = on)`, then `grant select on … to authenticated`.
- Functions that must bypass RLS (`log_audit`, `transition_status`) are `security definer` with
  `set search_path = ''` and fully-qualified names.
- After schema changes: `npx supabase gen types typescript --remote > lib/supabase/database.types.ts`.

## Roles and permissions

- `app_role`: `admin`, `manager`, `service_admin`, `staff`, stored on `profiles.role`; `public.auth_role()` returns
  the caller's role, or null when the profile is inactive.
- Admin passes every policy. Only Admin creates logins and edits roles. Admin and Service Admin manage field
  employees (mechanics, helpers) and the customer VIP flag. Staff never see reports or margins.
- Enforce three times: hide in the UI (`can()`), `requireRole()` in the action, RLS in Postgres. RLS is the one that
  must never be missing.

## Workflow and history

- Status changes go only through `rpc('transition_status', { p_entity, p_id, p_to, p_remarks })`; never update
  `status` directly. Cancel requires remarks.
- `audit_logs` is append-only and written only by the `log_audit()` trigger. No module inserts into it. The History
  tab reads it through `features/audit/audit.queries.ts`.

## Queries

- Select only the columns the page needs; map rows to the Zod/DTO type before returning.
- Always filter `deleted_at is null` unless showing deleted records on purpose.
- Handle `error` from every Supabase call: throw in queries (caught by `error.tsx`), return `{ ok: false }` in actions.
