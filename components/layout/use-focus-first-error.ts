"use client"

import { useEffect, useRef } from "react"

const CONTROLS = 'input:not([type="hidden"]), textarea, button, [role="combobox"]'

/**
 * After a save that came back with field errors, brings the first wrong field into view and puts the cursor in it, so a long form
 * never looks as if nothing happened. Give the returned ref to the `<form>`. A field counts as wrong through `data-invalid` on its
 * `Field` or `aria-invalid` on the control. An error that belongs to no field is left where it is.
 */
export function useFocusFirstError(state: { ok: boolean } | null) {
  const ref = useRef<HTMLFormElement>(null)
  useEffect(() => {
    if (!state || state.ok) return
    const invalid = ref.current?.querySelector<HTMLElement>('[data-invalid="true"], [aria-invalid="true"]')
    if (!invalid) return
    const control = invalid.matches(CONTROLS) ? invalid : invalid.querySelector<HTMLElement>(CONTROLS)
    invalid.scrollIntoView({ block: "center" })
    control?.focus({ preventScroll: true })
  }, [state])
  return ref
}
