"use client"

import Link from "next/link"
import { useActionState } from "react"
import { CircleCheck, Tag } from "lucide-react"
import { FieldText } from "@/components/layout/field-text"
import { SectionCard } from "@/components/layout/section-card"
import { useResultKey } from "@/components/layout/use-result-key"
import { useFocusFirstError } from "@/components/layout/use-focus-first-error"
import { useSuccessToast } from "@/components/layout/use-success-toast"
import { Button } from "@/components/ui/button"
import { FieldGroup } from "@/components/ui/field"
import { Spinner } from "@/components/ui/spinner"
import { Switch } from "@/components/ui/switch"
import { createVehicleType, updateVehicleType } from "@/features/vehicle-types/vehicle-types.actions"
import type { VehicleTypeDetails } from "@/features/vehicle-types/vehicle-types.queries"

/** One form for adding and editing a vehicle type. Pass `vehicleType` to edit. */
export function VehicleTypeForm({ vehicleType, cancelHref }: { vehicleType?: VehicleTypeDetails; cancelHref: string }) {
  const [state, action, pending] = useActionState(vehicleType ? updateVehicleType : createVehicleType, null)
  const formRef = useFocusFirstError(state)
  useSuccessToast(state, (saved) => saved)
  const round = useResultKey(state)
  const errors = state && !state.ok ? state.fieldErrors : undefined
  const typed = state && !state.ok ? state.values : undefined
  const isActive = typed ? typed.isActive === "on" : (vehicleType?.isActive ?? true)

  return (
    <form ref={formRef} action={action} className="max-w-2xl space-y-6" noValidate>
      {vehicleType ? <input type="hidden" name="id" value={vehicleType.id} /> : null}

      <SectionCard title="Type" icon={Tag}>
        <FieldGroup>
          <FieldText name="name" label="Type name" errors={errors} defaultValue={typed?.name ?? vehicleType?.name ?? ""} required />
        </FieldGroup>
      </SectionCard>

      {vehicleType ? (
        <SectionCard title="Status" icon={CircleCheck}>
          <div className="flex items-center gap-3">
            <Switch key={round} id="isActive" name="isActive" defaultChecked={isActive} />
            <label htmlFor="isActive" className="text-sm font-medium">Active</label>
          </div>
          <p className="text-sm text-muted-foreground">
            Switch off a type that should no longer be chosen. Vehicles that already have it keep it.
          </p>
        </SectionCard>
      ) : null}

      {state && !state.ok && !errors ? (
        <p role="alert" className="text-sm text-destructive">{state.error}</p>
      ) : null}

      <div className="flex gap-2">
        <Button type="submit" disabled={pending}>
          {pending ? <Spinner /> : null}
          {pending ? "Saving…" : vehicleType ? "Save changes" : "Add vehicle type"}
        </Button>
        <Button asChild variant="outline"><Link href={cancelHref}>Cancel</Link></Button>
      </div>
    </form>
  )
}
