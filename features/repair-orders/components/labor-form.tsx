"use client"

import Link from "next/link"
import { useActionState, useState } from "react"
import { FieldText } from "@/components/layout/field-text"
import { SelectField } from "@/components/layout/select-field"
import { useFocusFirstError } from "@/components/layout/use-focus-first-error"
import { useSuccessToast } from "@/components/layout/use-success-toast"
import { Button } from "@/components/ui/button"
import { Field, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Spinner } from "@/components/ui/spinner"
import { addLaborCharge } from "@/features/repair-orders/repair-orders.actions"
import { CHARGE_TYPES } from "@/features/repair-orders/repair-orders.schema"

/** Add one charge, spare parts or labor (shown in a window on the repair order's page). */
export function LaborForm({ repairOrderId, cancelHref }: { repairOrderId: string; cancelHref: string }) {
  const [state, action, pending] = useActionState(addLaborCharge, null)
  const formRef = useFocusFirstError(state)
  useSuccessToast(state, (saved) => saved)
  const errors = state && !state.ok ? state.fieldErrors : undefined
  const typed = state && !state.ok ? state.values : undefined
  const [type, setType] = useState(typed?.chargeType || "parts")

  return (
    <form ref={formRef} action={action} className="space-y-6" noValidate>
      <input type="hidden" name="repairOrderId" value={repairOrderId} />
      <FieldGroup>
        <Field data-invalid={Boolean(errors?.chargeType)}>
          <FieldLabel htmlFor="chargeType">Type</FieldLabel>
          <SelectField id="chargeType" name="chargeType" options={[...CHARGE_TYPES]} value={type} onValueChange={setType} invalid={Boolean(errors?.chargeType)} />
          <FieldError errors={errors?.chargeType?.map((message) => ({ message }))} />
        </Field>
        <FieldText name="description" label="Description" errors={errors} defaultValue={typed?.description} required description="The part or the work, like Oil filter or Engine overhaul." />
        {type === "parts" ? (
          <FieldText name="quantity" label="Quantity" inputMode="numeric" maxDigits={5} errors={errors} defaultValue={typed?.quantity ?? "1"} required />
        ) : null}
        <FieldText name="amount" label={type === "parts" ? "Price each (₱)" : "Amount (₱)"} inputMode="decimal" errors={errors} defaultValue={typed?.amount} required />
      </FieldGroup>

      {state && !state.ok && !errors ? <p role="alert" className="text-sm text-destructive">{state.error}</p> : null}

      <div className="flex gap-2">
        <Button type="submit" disabled={pending}>
          {pending ? <Spinner /> : null}
          {pending ? "Saving…" : "Add charges"}
        </Button>
        <Button asChild variant="outline"><Link href={cancelHref}>Cancel</Link></Button>
      </div>
    </form>
  )
}
