"use client"

import Link from "next/link"
import { useActionState, useState } from "react"
import { ComboboxField } from "@/components/layout/combobox-field"
import { DateField } from "@/components/layout/date-field"
import { FieldText, FieldTextarea } from "@/components/layout/field-text"
import { SearchSelectField } from "@/components/layout/search-select-field"
import { useFocusFirstError } from "@/components/layout/use-focus-first-error"
import { useSuccessToast } from "@/components/layout/use-success-toast"
import { Button } from "@/components/ui/button"
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Spinner } from "@/components/ui/spinner"
import { createVehicle, updateVehicle } from "@/features/customers/customers.actions"
import type { VehicleRow } from "@/features/customers/customers.queries"
import { UNIT_TYPES } from "@/features/customers/unit-types"
import type { BrandChoice } from "@/features/vehicle-brands/vehicle-brands.queries"

/** One form for adding and editing a customer's vehicle (shown in a window on the customer's page). Pass `vehicle` to edit. */
export function VehicleForm({
  customerId, vehicle, brands, cancelHref,
}: {
  customerId: string; vehicle?: VehicleRow; brands: BrandChoice[]; cancelHref: string
}) {
  const [state, action, pending] = useActionState(vehicle ? updateVehicle : createVehicle, null)
  const formRef = useFocusFirstError(state)
  useSuccessToast(state, (saved) => saved)
  const errors = state && !state.ok ? state.fieldErrors : undefined
  const typed = state && !state.ok ? state.values : undefined

  const v: Record<string, string> = typed ?? {
    unitType: vehicle?.unitType ?? "",
    brandId: vehicle?.brandId ?? "",
    makeModel: vehicle?.makeModel ?? "",
    plateNo: vehicle?.plateNo ?? "",
    chassisNo: vehicle?.chassisNo ?? "",
    serialNo: vehicle?.serialNo ?? "",
    warrantyUntil: vehicle?.warrantyUntil ?? "",
    notes: vehicle?.notes ?? "",
  }
  const [brandId, setBrandId] = useState(v.brandId)
  // Switched-off brands are not offered, except the one this vehicle already has.
  const brandOptions = brands.filter((b) => b.isActive || b.id === vehicle?.brandId).map((b) => ({ value: b.id, label: b.name }))

  return (
    <form ref={formRef} action={action} className="space-y-6" noValidate>
      <input type="hidden" name="customerId" value={customerId} />
      {vehicle ? <input type="hidden" name="id" value={vehicle.id} /> : null}

      <FieldGroup>
        <div className="grid gap-5 sm:grid-cols-2">
          <ComboboxField name="unitType" label="Unit type" options={UNIT_TYPES} errors={errors} defaultValue={v.unitType} description="Not in the list? Choose Others and type the name." />
          <Field data-invalid={Boolean(errors?.brandId)}>
            <FieldLabel htmlFor="brandId">Brand</FieldLabel>
            <SearchSelectField
              id="brandId" name="brandId" value={brandId} onValueChange={setBrandId} options={brandOptions}
              placeholder="Choose a brand" emptyLabel="No brand" emptyText="No brand found." invalid={Boolean(errors?.brandId)}
            />
            <FieldDescription>Missing one? It is added under Vehicles, Brands.</FieldDescription>
            <FieldError errors={errors?.brandId?.map((message) => ({ message }))} />
          </Field>
          <FieldText name="makeModel" label="Model" errors={errors} defaultValue={v.makeModel} />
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
