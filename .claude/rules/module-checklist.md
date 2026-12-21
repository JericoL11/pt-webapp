# Checklist: adding a module

Build every module the same way. Mechanics (build step 4) is the reference module; copy its shape.

1. **Branch**: `git switch main && git switch -c feature/<module>` (see `git.md`).
2. **Migration** (`npx supabase migration new <module>`): table + audit columns, RLS on, grants to
   `authenticated` (revoke defaults first), policies, `set_audit_columns` and `log_audit` triggers, indexes, and
   pgTAP checks in `supabase/tests/database/`. Then regenerate types.
3. **Schema** `features/<module>/<module>.schema.ts`: Zod schema for the form input; export inferred types.
4. **Queries** `features/<module>/<module>.queries.ts`: `import 'server-only'`; `list<Module>s(filters)`,
   `get<Module>(id)`; select only needed columns; exclude soft-deleted rows.
5. **Actions** `features/<module>/<module>.actions.ts`: `'use server'`; `create…`, `update…`, `delete…` (soft);
   each starts with `requireRole([...])`, `safeParse`s input, returns `ActionResult`, revalidates the list path.
   Status changes call `rpc('transition_status', …)`.
6. **Components** `features/<module>/components/`: `<module>-columns.tsx`, `<module>-table.tsx`,
   `<module>-form.tsx` (one form for create and edit), `<module>-details.tsx` if it has a details page.
7. **Pages** under `app/(app)/<module>/`: `page.tsx` (list), `new/page.tsx`, `[id]/edit/page.tsx`, and
   `[id]/page.tsx` with **Details · History** tabs where the module has a details page. Data inside `<Suspense>`.
8. **Navigation**: add the item to the sidebar config with its icon, group and allowed roles.
9. **Permissions**: add the module's entries to the `can()` map in `lib/dal/permissions.ts`.
10. **Verify**: `npm run lint` and `npm run build` pass; click through as each role (Admin, Manager, Service Admin,
    Staff); confirm RLS blocks what the UI hides; check the History tab shows create/update entries.
11. **Commit** on the feature branch: `<Feature>: <what changed>`; merge to `main` when the step is done.
