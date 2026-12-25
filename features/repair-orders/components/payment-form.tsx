"use client"

import Link from "next/link"
import { useActionState } from "react"
import { DateField } from "@/components/layout/date-field"
import { FieldText, FieldTextarea } from "@/components/layout/field-text"
import { useFocusFirstError } from "@/components/layout/use-focus-first-error"
import { useSuccessToast } from "@/components/layout/use-success-toast"
import { Button } from "@/components/ui/button"
import { FieldGroup } from "@/components/ui/field"
import { Spinner } from "@/components/ui/spinner"
import { addPayment } from "@/features/repair-orders/repair-orders.actions"

/** Record a payment (shown in a window on the repair order's page). Partial payments are fine. */
export function PaymentForm({
  repairOrderId, defaultDate, balance, cancelHref,
}: {
  repairOrderId: string; defaultDate: string; balance: number; cancelHref: string
}) {
  const [state, action, pending] = useActionState(addPayment, null)
  const formRef = useFocusFirstError(state)
  useSuccessToast(state, (saved) => saved)
  const errors = state && !state.ok ? state.fieldErrors : undefined
  const typed = state && !state.ok ? state.values : undefined
  const v: Record<string, string> = typed ?? { paidOn: defaultDate, amount: balance > 0 ? String(balance) : "", reference: "", notes: "" }

  return (
    <form ref={formRef} action={action} className="space-y-6" noValidate>
      <input type="hidden" name="repairOrderId" value={repairOrderId} />
      <FieldGroup>
        <div className="grid gap-5 sm:grid-cols-2">
          <DateField name="paidOn" label="Date paid" errors={errors} defaultValue={v.paidOn} required />
          <FieldText name="amount" label="Amount (₱)" inputMode="decimal" errors={errors} defaultValue={v.amount} required description="The balance is filled in. Change it for a partial payment." />
          <div className="sm:col-span-2">
            <FieldText name="reference" label="Reference" errors={errors} defaultValue={v.reference} description="Cheque, receipt or transfer number, if there is one." />
          </div>
          <div className="sm:col-span-2">
            <FieldTextarea name="notes" label="Notes" errors={errors} defaultValue={v.notes} rows={2} />
          </div>
        </div>
      </FieldGroup>

      {state && !state.ok && !errors ? <p role="alert" className="text-sm text-destructive">{state.error}</p> : null}

      <div className="flex gap-2">
        <Button type="submit" disabled={pending}>
          {pending ? <Spinner /> : null}
          {pending ? "Saving…" : "Add payment"}
        </Button>
        <Button asChild variant="outline"><Link href={cancelHref}>Cancel</Link></Button>
      </div>
    </form>
  )
}
