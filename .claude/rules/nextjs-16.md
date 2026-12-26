---
paths:
  - "app/**"
  - "features/**"
  - "lib/**"
  - "components/**"
  - "proxy.ts"
  - "next.config.ts"
---

# Next.js 16 rules for this project

This Next.js version differs from older training data. Before using an API you are unsure of, read its page in
`node_modules/next/dist/docs/` (start with `app/guides/authentication-with-cache-components.md`,
`app/guides/data-security.md`, `app/guides/forms.md`). Heed deprecation notices.

## Cache Components is on (`cacheComponents: true`)

- Anything that reads the session, `cookies()`, `headers()` or Supabase data runs at request time and must render
  inside a `<Suspense>` boundary. Reading them outside a boundary is a build error.
- Push request reads down into small async components inside `<Suspense>`; never `await` the session at the top of a
  layout (it blocks `{children}`). The one deliberate exception is the signed-in shell: `app/(app)/layout.tsx` renders
  `<Suspense fallback={<AppLoading />}><AppShell>…</AppShell></Suspense>`, and `AppShell` awaits the user, so the sidebar and
  the page appear together behind one full-screen spinner instead of the page showing first and the sidebar popping in.
  Do not put another sidebar-only Suspense back; pages keep their own `<Suspense>` skeletons for their data.
- Do not put Supabase queries inside `'use cache'` / `'use cache: remote'`: results depend on the signed-in user
  and RLS. App data is read fresh on every request.
- `getCurrentUser()` in `lib/dal` is wrapped in React's `cache`, and `requireUser()`/`requireRole()` use it: one profile lookup per page
  load, however many components and queries ask. Do not put it in `'use cache: private'` (that has its own scope, so it looks up again).
  The memory ends with the request; in Server Actions every call is a fresh lookup.
- Reading the Supabase session checks the token against the clock (`Date.now()`). With Partial Prefetching that
  throws "unstable value Date.now() while prerendering" even inside `<Suspense>` after `cookies()`. `loadUser()` in
  `lib/dal/user.ts` calls `await io()` (from `next/cache`) first; do the same before any other clock or random read.
- Cache keys and `cacheTag` values are stored in plain text: never put tokens, emails or personal data in them.

## Mutations (Server Actions)

- Every action calls `requireRole([...])` first and validates input with Zod `safeParse`. Never trust hidden fields,
  role values or ids from the client without checking them on the server.
- Forms are Client Components using React `useActionState(action, initialState)`; the action signature is
  `(prevState, formData) => Promise<ActionResult>`. Return submitted values to keep fields filled after errors.
- After a write: `revalidatePath('/<module>')` for lists that changed, then `redirect()` to the next page, or
  `refresh()` to stay. `updateTag` only works in Server Actions and only for tagged cached data (we have none yet).

## Auth

- `proxy.ts` (the renamed `middleware.ts`; the old name is deprecated) refreshes the Supabase session cookie and
  redirects signed-out users to `/login`. It is optimistic only: matcher changes can silently skip routes, so
  pages, actions and route handlers always check again through `lib/dal`.
- Proxy runs on Node.js by default; do not set `runtime` in it. Use a matcher that excludes `_next/static`,
  `_next/image`, favicon and files in `public/`.
- `forbidden()` / `unauthorized()` need `experimental.authInterrupts: true` in `next.config.ts`; render
  `app/forbidden.tsx` ("You don't have access to this page").

## Route Handlers

- GET handlers that read the session already run at request time. Do **not** add `export const dynamic`
  (unsupported with Cache Components). Used for Excel exports: `app/(app)/reports/export/[report]/route.ts`.

## Links and params

- `params` and `searchParams` are Promises: `const { id } = await params`.
- Details pages use `?edit=1` (customers) and `?tab=history` in the URL so Back and shared links work.

## After a successful action

- Create and update actions return `ActionResult<Saved>` (`{ message, next }`) instead of calling `redirect()`; the form
  calls `useSuccessToast`, which shows the toast and then `router.push(next)`. A silent redirect hides that the save
  worked. Keep `revalidatePath` in the action.
- `revalidatePath` inside an action re-renders the page the person is on. If that page shows the record being
  deleted it becomes a 404 before any state-driven toast can run: delete from a click handler (see
  `delete-mechanic-button.tsx`) and toast there.

## Sign-in and pages that Next keeps alive

- Sign-in is the one form that does not use `useSuccessToast`. Setting the session cookie makes Next re-render `/login`, and
  `LoginGate` redirects a signed-in visitor, so the form is replaced before React commits the action result: a toast or an
  overlay driven by `state` never shows. `login-form.tsx` therefore wraps the action: it calls `toast.success` and sets its
  own `signedIn` flag the moment the server answers. Do the same for any action whose success changes what the page redirects to.
- With Cache Components, Next keeps a page you left mounted but hidden and brings it back as it was. Local state set for
  "we are leaving" (like `signedIn`) must be reset in an effect cleanup, or the page returns stuck (the login form after sign-out).

## List filters

- List pages use `DataTableList` (TanStack Table). Small lists filter in the browser and set no search params; Repair orders and Expenses are paged
  on the server through search params (`?q=`, `?status=`, `?page=`, `?size=`, `?sort=`): the table calls `router.push(..., { scroll: false })` inside a
  transition and fades its rows while the Server Component reads the next page. The Scheduler, Reports and Transaction
  logs still filter on the server: there a filter form that sets search params is `ListFilters` (`components/layout/list-filters.tsx`), not a plain `<form>`: a
  plain GET form reloads the whole page (the sidebar flashes its loading state). `ListFilters` builds the query string
  from the fields (empty ones left out, so `limit` never carries over) and navigates with `router.push` inside a
  transition, so only the list re-renders and `isPending` drives the Search spinner (`FilterSubmit`) and the faded rows.
  (`next/form` also navigates on the client but gives no pending state, which is why we do not use it for lists.)
- Moving to another page shows one indicator: the `(app)` layout renders `PageLoading` (the "Loading…" pill) after any click on an
  internal link to a different address (a different path, or the same path with different `?` params, such as opening a window with `?payment=new` or a tab with `?tab=history`; a link inside `data-no-page-loading` is skipped). Next changes the path as soon as the new page's `<Suspense>` skeleton appears, not when its
  data is ready, so the pill is also rendered by `PageSkeleton` (same component, same place) and stays until the data arrives.
  Next keeps the old page on screen until the new one is ready, so skeletons alone do not show on navigation. Keep it the only
  spinner for navigation. `usePathname()` and `useSearchParams()` need their own `<Suspense>`; reset state on a path change while rendering, not in an
  effect (lint rule `set-state-in-effect`).
- Browser lists read at most `LIST_MAX_ROWS` rows (500) and hand them all to the table. Lists that keep growing (Repair orders,
  Expenses, Transaction logs) are paged on the server.
