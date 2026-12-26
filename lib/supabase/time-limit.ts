/**
 * Time limits for the database, so a request that never gets an answer ends in an error page with "Try again" instead of a page
 * that loads forever. Server-side only (proxy, Server Components, Server Actions).
 */

/** How long one read may take. */
export const READ_LIMIT_MS = 10_000
/** How long checking or refreshing the session may take, all its retries together. */
export const SESSION_LIMIT_MS = 10_000

/** Database functions that only read but are called with POST, like every `rpc()`. */
const READ_FUNCTIONS = ["field_daily_rates", "task_order_refs"]

/**
 * Only requests that are safe to give up on. A save is never cut off: it may have reached the database, and "could not be saved"
 * would then be wrong. File uploads and downloads can be slow for a good reason, so storage is left alone too.
 */
function mayGiveUp(url: string, method: string) {
  const { pathname } = new URL(url)
  if (pathname.startsWith("/rest/v1/rpc/")) return READ_FUNCTIONS.includes(pathname.slice("/rest/v1/rpc/".length))
  if (pathname.startsWith("/rest/v1/")) return method === "GET" || method === "HEAD"
  if (pathname.startsWith("/auth/v1/")) return method === "GET" || pathname.endsWith("/token") || pathname.endsWith("/logout")
  return false
}

/** `fetch` for the Supabase clients: the same, but a read is stopped after `READ_LIMIT_MS`. */
export const limitedFetch: typeof fetch = async (input, init) => {
  const request = input instanceof Request ? input : null
  const url = request ? request.url : String(input)
  const method = (init?.method ?? request?.method ?? "GET").toUpperCase()
  if (!mayGiveUp(url, method)) return fetch(input, init)

  const limit = AbortSignal.timeout(READ_LIMIT_MS)
  const own = init?.signal ?? request?.signal
  try {
    return await fetch(input, { ...init, signal: own ? AbortSignal.any([own, limit]) : limit })
  } catch (error) {
    // supabase-js tries a failed read three more times, except an "AbortError": without this name the wait would be four times as long.
    if (limit.aborted) throw new DOMException("The database took too long to answer.", "AbortError")
    throw error
  }
}

/** The promise's result, or an error once `ms` have passed (the work itself is not stopped). */
export async function withTimeLimit<T>(work: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined
  const limit = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error("The database took too long to answer.")), ms)
  })
  try {
    return await Promise.race([work, limit])
  } finally {
    clearTimeout(timer)
  }
}
