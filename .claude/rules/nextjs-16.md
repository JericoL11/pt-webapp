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
  layout (it blocks `{children}`).
- Do not put Supabase queries inside `'use cache'` / `'use cache: remote'`: results depend on the signed-in user
  and RLS. App data is read fresh on every request.
- `getCurrentUser()` in `lib/dal` may use `'use cache: private'` (browser-only cache of the session, used while
  rendering). Server Actions and Route Handlers re-verify with `requireRole()`, which reads the session directly.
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
