"use client"

import Link from "next/link"
import { useActionState } from "react"
import { FieldText } from "@/components/layout/field-text"
import { useFocusFirstError } from "@/components/layout/use-focus-first-error"
import { useSuccessToast } from "@/components/layout/use-success-toast"
import { Button } from "@/components/ui/button"
import { FieldGroup } from "@/components/ui/field"
import { Spinner } from "@/components/ui/spinner"
import { addLaborCharge } from "@/features/repair-orders/repair-orders.actions"

/** Add one labor charge (shown in a window on the repair order's page). */
export function LaborForm({ repairOrderId, cancelHref }: { repairOrderId: string; cancelHref: string }) {
  const [state, action, pending] = useActionState(addLaborCharge, null)
  const formRef = useFocusFirstError(state)
  useSuccessToast(state, (saved) => saved)
  const errors = state && !state.ok ? state.fieldErrors : undefined
  const typed = state && !state.ok ? state.values : undefined

  return (
    <form ref={formRef} action={action} className="space-y-6" noValidate>
      <input type="hidden" name="repairOrderId" value={repairOrderId} />
      <FieldGroup>
        <FieldText name="description" label="Description" errors={errors} defaultValue={typed?.description} required description="What the work is, like Engine overhaul." />
        <FieldText name="amount" label="Amount (₱)" inputMode="decimal" errors={errors} defaultValue={typed?.amount} required />
      </FieldGroup>

      {state && !state.ok && !errors ? <p role="alert" className="text-sm text-destructive">{state.error}</p> : null}

      <div className="flex gap-2">
        <Button type="submit" disabled={pending}>
          {pending ? <Spinner /> : null}
          {pending ? "Saving…" : "Add labor charge"}
        </Button>
        <Button asChild variant="outline"><Link href={cancelHref}>Cancel</Link></Button>
      </div>
    </form>
  )
}
