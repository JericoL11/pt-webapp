# Architecture: feature modules + server-only Data Access Layer

The full blueprint is the shared doc "PT Cebu fleet service app: developer blueprint"; `docs/PLAN.md` summarizes it.
This is **not** the .NET Repository pattern. The Supabase client is already a typed query builder, and Row Level
Security (RLS) in Postgres is the real permission check, so there is no generic repository or service layer.

## Folder layout

```
app/
  (auth)/login/                 public pages
  (app)/                        signed-in pages (layout renders the sidebar)
    <module>/page.tsx           list (the module's main page)
    <module>/new/page.tsx       create form (Repair orders only; others create in a window on the list, ?new=1)
    <module>/[id]/page.tsx      details: tabs Details | History
    <module>/[id]/edit/page.tsx update form (same form component as create)
  forbidden.tsx                 shown by forbidden()
features/<module>/
  <module>.schema.ts            Zod schemas + inferred types (the DTOs)
  <module>.queries.ts           import 'server-only'; reads
  <module>.actions.ts           'use server'; writes
  components/                   <module>-table.tsx (DataTableList), <module>-form.tsx, <module>-details.tsx
features/audit/                 audit.queries.ts + record-history.tsx (History tab, shared)
lib/
  supabase/server.ts            createClient() for Server Components, actions, route handlers (cookies)
  supabase/client.ts            createClient() for Client Components (browser)
  supabase/admin.ts             import 'server-only'; secret key; ONLY for auth.admin (creating users)
  supabase/database.types.ts    generated: npx supabase gen types typescript --remote
  dal/                          getCurrentUser · requireUser · requireRole · can (permissions map)
  excel/                        report export helpers (see the excel-reports skill)
components/ui/                  shadcn components (generated, do not hand-edit beyond small tweaks)
components/                     app-wide components (sidebar, page header, status badge, vip badge)
supabase/migrations/            SQL migrations: tables, RLS, grants, triggers, views, functions
proxy.ts                        refreshes the Supabase session cookie; optimistic redirect to /login
```

## What each file may do

| File | May | Must not |
|---|---|---|
| `page.tsx` | Compose components, read `params`/`searchParams`, wrap data in `<Suspense>` | Call Supabase directly |
| `*.queries.ts` | `import 'server-only'`; call `getCurrentUser()`/`requireRole()`; typed `select`; return DTOs | Write data; return raw rows with fields the UI doesn't need |
| `*.actions.ts` | `'use server'`; `requireRole()` first; Zod `safeParse`; insert/update/`rpc()`; `revalidatePath`/`refresh`/`redirect`; return `ActionResult` | Trust anything from the client; skip the role check; use the admin client (except user creation) |
| `components/*` | Render; Client Components only where interaction is needed | Import `*.queries.ts`, `lib/supabase/server.ts` or `lib/supabase/admin.ts` into a Client Component |
| Postgres | Rules that span rows: totals view, `transition_status()`, triggers (`log_audit`, `guard_customer_vip`, `payment_status`, `set_audit_columns`), RLS | — |

## Shared types

```ts
// lib/action-result.ts
export type ActionResult<T = void> =
  | { ok: true; data: T }
  | { ok: false; error: string; fieldErrors?: Record<string, string[]> }
```

## .NET mapping (for orientation)

Controller → Server Action / Route Handler · Repository → `*.queries.ts` + `*.actions.ts` over the typed Supabase
client · DTO + validation → Zod schema · `[Authorize(Roles)]` → `requireRole()` + RLS · Middleware → `proxy.ts`
(optimistic only) · EF migrations → `supabase/migrations/*.sql`.
