"use client"

import Link from "next/link"
import { useActionState, useState } from "react"
import { DateField } from "@/components/layout/date-field"
import { FieldText, FieldTextarea } from "@/components/layout/field-text"
import { SearchSelectField } from "@/components/layout/search-select-field"
import { useFocusFirstError } from "@/components/layout/use-focus-first-error"
import { useResultKey } from "@/components/layout/use-result-key"
import { useSuccessToast } from "@/components/layout/use-success-toast"
import { Button } from "@/components/ui/button"
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Spinner } from "@/components/ui/spinner"
import { Switch } from "@/components/ui/switch"
import { createVehicle, updateVehicle } from "@/features/customers/customers.actions"
import type { VehicleRow } from "@/features/customers/customers.queries"
import type { BrandChoice } from "@/features/vehicle-brands/vehicle-brands.queries"
import type { TypeChoice } from "@/features/vehicle-types/vehicle-types.queries"

/** One form for adding and editing a customer's vehicle (shown in a window on the customer's page). Pass `vehicle` to edit. */
export function VehicleForm({
  customerId, vehicle, brands, types, cancelHref,
}: {
  customerId: string; vehicle?: VehicleRow; brands: BrandChoice[]; types: TypeChoice[]; cancelHref: string
}) {
  const [state, action, pending] = useActionState(vehicle ? updateVehicle : createVehicle, null)
  const formRef = useFocusFirstError(state)
  const round = useResultKey(state)
  useSuccessToast(state, (saved) => saved)
  const errors = state && !state.ok ? state.fieldErrors : undefined
  const typed = state && !state.ok ? state.values : undefined

  const v: Record<string, string> = typed ?? {
    typeId: vehicle?.typeId ?? "",
    brandId: vehicle?.brandId ?? "",
    makeModel: vehicle?.makeModel ?? "",
    plateNo: vehicle?.plateNo ?? "",
    chassisNo: vehicle?.chassisNo ?? "",
    serialNo: vehicle?.serialNo ?? "",
    engineNo: vehicle?.engineNo ?? "",
    purchaseDate: vehicle?.purchaseDate ?? "",
    warranty: vehicle?.underWarranty ? "on" : "",
    notes: vehicle?.notes ?? "",
  }
  const [brandId, setBrandId] = useState(v.brandId)
  const [typeId, setTypeId] = useState(v.typeId)
  const typeOptions = types.filter((t) => t.isActive || t.id === vehicle?.typeId).map((t) => ({ value: t.id, label: t.name }))
  // Switched-off brands are not offered, except the one this vehicle already has.
  const brandOptions = brands.filter((b) => b.isActive || b.id === vehicle?.brandId).map((b) => ({ value: b.id, label: b.name }))

  return (
    <form ref={formRef} action={action} className="space-y-6" noValidate>
      <input type="hidden" name="customerId" value={customerId} />
      {vehicle ? <input type="hidden" name="id" value={vehicle.id} /> : null}

      <FieldGroup>
        <div className="grid gap-5 sm:grid-cols-2">
          <Field data-invalid={Boolean(errors?.typeId)}>
            <FieldLabel htmlFor="typeId">Vehicle type</FieldLabel>
            <SearchSelectField
              id="typeId" name="typeId" value={typeId} onValueChange={setTypeId} options={typeOptions}
              placeholder="Choose a type" emptyLabel="No type" emptyText="No type found." invalid={Boolean(errors?.typeId)}
            />
            <FieldDescription>Missing one? It is added under Vehicles, Vehicle types.</FieldDescription>
            <FieldError errors={errors?.typeId?.map((message) => ({ message }))} />
          </Field>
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
          <FieldText name="engineNo" label="Engine number" errors={errors} defaultValue={v.engineNo} />
          <div className="sm:col-span-2">
            <FieldText name="serialNo" label="Serial number" errors={errors} defaultValue={v.serialNo} />
          </div>
          <DateField name="purchaseDate" label="Date of purchase" errors={errors} defaultValue={v.purchaseDate} />
          <Field>
            <FieldLabel htmlFor="warranty">Warranty</FieldLabel>
            <div className="flex min-h-10 items-center gap-3">
              <Switch key={round} id="warranty" name="warranty" defaultChecked={v.warranty === "on"} />
              <label htmlFor="warranty" className="text-sm font-medium">With warranty</label>
            </div>
          </Field>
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
