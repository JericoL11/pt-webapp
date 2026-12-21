/**
 * What every Server Action returns. Never throw for expected problems
 * (validation, permission); return { ok: false } so the form can show it.
 */
export type ActionResult<T = void> =
  | { ok: true; data: T }
  | {
      ok: false
      error: string
      fieldErrors?: Record<string, string[]>
      /** What the user typed, so the form can stay filled. Never include passwords. */
      values?: Record<string, string>
    }
