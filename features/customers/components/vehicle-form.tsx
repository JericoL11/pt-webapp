"use client"

import Link from "next/link"
import { useActionState } from "react"
import { ComboboxField } from "@/components/layout/combobox-field"
import { DateField } from "@/components/layout/date-field"
import { FieldText, FieldTextarea } from "@/components/layout/field-text"
import { useSuccessToast } from "@/components/layout/use-success-toast"
import { Button } from "@/components/ui/button"
import { FieldGroup } from "@/components/ui/field"
import { Spinner } from "@/components/ui/spinner"
import { createVehicle, updateVehicle } from "@/features/customers/customers.actions"
import type { VehicleRow } from "@/features/customers/customers.queries"
import { UNIT_TYPES } from "@/features/customers/unit-types"

/** One form for adding and editing a customer's vehicle (shown in a window on the customer's page). Pass `vehicle` to edit. */
export function VehicleForm({
  customerId, vehicle, cancelHref,
}: {
  customerId: string; vehicle?: VehicleRow; cancelHref: string
}) {
  const [state, action, pending] = useActionState(vehicle ? updateVehicle : createVehicle, null)
  useSuccessToast(state, (saved) => saved)
  const errors = state && !state.ok ? state.fieldErrors : undefined
  const typed = state && !state.ok ? state.values : undefined

  const v: Record<string, string> = typed ?? {
    unitType: vehicle?.unitType ?? "",
    makeModel: vehicle?.makeModel ?? "",
    plateNo: vehicle?.plateNo ?? "",
    chassisNo: vehicle?.chassisNo ?? "",
    serialNo: vehicle?.serialNo ?? "",
    warrantyUntil: vehicle?.warrantyUntil ?? "",
    notes: vehicle?.notes ?? "",
  }

  return (
    <form action={action} className="space-y-6" noValidate>
      <input type="hidden" name="customerId" value={customerId} />
      {vehicle ? <input type="hidden" name="id" value={vehicle.id} /> : null}

      <FieldGroup>
        <div className="grid gap-5 sm:grid-cols-2">
          <ComboboxField name="unitType" label="Unit type" options={UNIT_TYPES} errors={errors} defaultValue={v.unitType} description="Not in the list? Choose Others and type the name." />
          <FieldText name="makeModel" label="Make and model" errors={errors} defaultValue={v.makeModel} />
          <FieldText name="plateNo" label="Plate number" errors={errors} defaultValue={v.plateNo} description="Give at least one of plate, chassis or serial number." />
          <FieldText name="chassisNo" label="Chassis number" errors={errors} defaultValue={v.chassisNo} />
          <FieldText name="serialNo" label="Serial number" errors={errors} defaultValue={v.serialNo} />
          <DateField name="warrantyUntil" label="Warranty until" errors={errors} defaultValue={v.warrantyUntil} description="Leave blank if there is no warranty." />
          <div className="sm:col-span-2">
            <FieldTextarea name="notes" label="Notes" errors={errors} defaultValue={v.notes} />
          </div>
        </div>
      </FieldGroup>

      {state && !state.ok && !errors ? (
        <p role="alert" className="text-sm text-destructive">{state.error}</p>
      ) : null}

      <div className="flex gap-2">
        <Button type="submit" disabled={pending}>
          {pending ? <Spinner /> : null}
          {pending ? "Saving…" : vehicle ? "Save changes" : "Add vehicle"}
        </Button>
        <Button asChild variant="outline"><Link href={cancelHref}>Cancel</Link></Button>
      </div>
    </form>
  )
}
