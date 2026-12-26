/**
 * Sign out after a time without activity. The last click, key, scroll or touch is kept as a time in a cookie, so every tab
 * shares it and proxy.ts can still refuse a session left idle after the browser was closed. The time is always by the server's clock.
 */
export const IDLE_LIMIT_MS = 30 * 60 * 1000
/** How long before the limit the "still there?" warning shows. */
export const IDLE_WARNING_MS = 60 * 1000
export const ACTIVITY_COOKIE = "last-activity"
/** Much longer than the limit: an expired cookie would look like a fresh session. */
export const ACTIVITY_COOKIE_OPTIONS = { path: "/", maxAge: 60 * 60 * 24 * 365, sameSite: "lax" } as const

/** False when there is no time yet (a session from before this rule): the first activity stamps it. */
export function isIdle(value: string | undefined, now: number) {
  const last = Number(value)
  return last > 0 && now - last >= IDLE_LIMIT_MS
}
