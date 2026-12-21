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

/**
 * What a create, update or delete action returns on success: the message for the toast and
 * where to go next. The form shows the toast and navigates (see useSuccessToast), so the
 * person always sees that the save worked.
 */
export type Saved = { message: string; next?: string }
