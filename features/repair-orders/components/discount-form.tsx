"use client"

import Link from "next/link"
import { Trash2 } from "lucide-react"
import { startTransition, useActionState, useState } from "react"
import { FieldText } from "@/components/layout/field-text"
import { useFocusFirstError } from "@/components/layout/use-focus-first-error"
import { useSuccessToast } from "@/components/layout/use-success-toast"
import { Button } from "@/components/ui/button"
import { FieldGroup } from "@/components/ui/field"
import { Spinner } from "@/components/ui/spinner"
import { setDiscount } from "@/features/repair-orders/repair-orders.actions"
import { discountOf, vatOf } from "@/features/repair-orders/repair-orders.schema"
import { formatMoney } from "@/lib/format"

/** Give, change or remove the discount of a repair order, showing what it does to the total before it is saved. */
export function DiscountForm({
  repairOrderId, subtotal, percent, vatBase, amountPaid, cancelHref,
}: {
  repairOrderId: string; subtotal: number; percent: number; vatBase: number; amountPaid: number; cancelHref: string
}) {
  const [state, action, pending] = useActionState(setDiscount, null)
  const formRef = useFocusFirstError(state)
  useSuccessToast(state, (saved) => saved)
  const errors = state && !state.ok ? state.fieldErrors : undefined
  const typed = state && !state.ok ? state.values : undefined
  const [value, setValue] = useState(typed?.percent ?? (percent ? String(percent) : ""))
  const rate = Math.min(100, Number(value) || 0)
  const off = discountOf(subtotal, rate)
  const vat = vatOf(vatBase, rate) // 0 when the order has no VAT
  const total = subtotal - off + vat

  // The same save as typing 0, without having to know that.
  function remove() {
    const form = new FormData()
    form.set("repairOrderId", repairOrderId)
    form.set("percent", "0")
    startTransition(() => action(form))
  }

  return (
    <form ref={formRef} action={action} className="space-y-6" noValidate>
      <input type="hidden" name="repairOrderId" value={repairOrderId} />
      <FieldGroup>
        <FieldText name="percent" label="Discount (%)" inputMode="decimal" errors={errors} defaultValue={value} onValueChange={setValue} required description="Taken off all the charges." />
      </FieldGroup>

      <dl className="space-y-1 rounded-md border p-4 text-sm" aria-live="polite">
        {[["Charges", subtotal], ["Discount", -off], ...(vatBase > 0 ? [["VAT", vat]] : []), ["Total to pay", total], ["Paid", amountPaid], ["Balance", total - amountPaid]].map(([label, amount]) => (
          <div key={label} className="flex justify-between gap-4">
            <dt className="text-muted-foreground">{label}</dt>
            <dd className="tabular-nums">{formatMoney(amount as number)}</dd>
          </div>
        ))}
      </dl>

      {state && !state.ok && !errors ? <p role="alert" className="text-sm text-destructive">{state.error}</p> : null}

      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={pending}>
          {pending ? <Spinner /> : null}
          {pending ? "Saving…" : "Save discount"}
        </Button>
        <Button asChild variant="outline"><Link href={cancelHref}>Cancel</Link></Button>
        {percent > 0 ? (
          <Button type="button" variant="outline" className="text-destructive sm:ml-auto" disabled={pending} onClick={remove}><Trash2 /> Remove discount</Button>
        ) : null}
      </div>
    </form>
  )
}
