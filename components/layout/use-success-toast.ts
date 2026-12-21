"use client"

import { useEffect, useRef } from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import type { ActionResult } from "@/lib/action-result"

/**
 * Shows a success toast once for each successful action result, then goes to `next` when the
 * result names one. Use it in every form that creates or updates something:
 *
 *   const [state, action, pending] = useActionState(createThing, null)
 *   useSuccessToast(state, (saved) => saved)        // when the action returns Saved
 */
export function useSuccessToast<T>(
  state: ActionResult<T> | null,
  describe: (data: T) => { message: string; next?: string }
) {
  const router = useRouter()
  const handled = useRef<unknown>(null)
  const describeRef = useRef(describe)
  useEffect(() => {
    describeRef.current = describe
  })

  useEffect(() => {
    if (!state?.ok || handled.current === state) return
    handled.current = state
    const { message, next } = describeRef.current(state.data)
    toast.success(message)
    if (next) router.push(next)
  }, [state, router])
}
