"use client"

import { SectionCard } from "@/components/layout/section-card"
import { CircleCheck, Wrench } from "lucide-react"
import Link from "next/link"
import { useActionState } from "react"
import { DateField } from "@/components/layout/date-field"
import { FieldText } from "@/components/layout/field-text"
import { useResultKey } from "@/components/layout/use-result-key"
import { useSuccessToast } from "@/components/layout/use-success-toast"
import { SelectField } from "@/components/layout/select-field"
import { Button } from "@/components/ui/button"
import { Field, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Spinner } from "@/components/ui/spinner"
import { Switch } from "@/components/ui/switch"
import { createMechanic, updateMechanic } from "@/features/mechanics/mechanics.actions"
import type { MechanicDetails } from "@/features/mechanics/mechanics.queries"
import { POSITION_HELP, POSITION_LABELS, POSITION_VALUES } from "@/features/mechanics/mechanics.schema"

/** One form for adding and editing a mechanic or helper. Pass `mechanic` to edit. */
export function MechanicForm({ mechanic }: { mechanic?: MechanicDetails }) {
  const [state, action, pending] = useActionState(mechanic ? updateMechanic : createMechanic, null)
  useSuccessToast(state, (saved) => saved)
  const round = useResultKey(state)
  const errors = state && !state.ok ? state.fieldErrors : undefined
  const typed = state && !state.ok ? state.values : undefined

  const v: Record<string, string> = typed ?? {
    firstName: mechanic?.firstName ?? "",
    lastName: mechanic?.lastName ?? "",
    position: mechanic?.position ?? "",
    phone: mechanic?.phone ?? "",
    email: mechanic?.email ?? "",
    hireDate: mechanic?.hireDate ?? "",
    dailyRate: mechanic?.dailyRate ?? "",
  }
  const isActive = typed ? typed.isActive === "on" : (mechanic?.isActive ?? true)

  return (
    <form action={action} className="max-w-2xl space-y-6" noValidate>
      {mechanic ? <input type="hidden" name="id" value={mechanic.id} /> : null}

      <SectionCard title={mechanic ? `Mechanic ${mechanic.employeeNo}` : "Mechanic or helper"} icon={Wrench}>
        <FieldGroup>
          <div className="grid gap-5 sm:grid-cols-2">
            <FieldText name="firstName" label="First name" errors={errors} defaultValue={v.firstName} required />
            <FieldText name="lastName" label="Last name" errors={errors} defaultValue={v.lastName} required />
            <Field data-invalid={Boolean(errors?.position)}>
              <FieldLabel htmlFor="position">Position<span className="text-destructive"> *</span></FieldLabel>
              <SelectField
                id="position" name="position" defaultValue={v.position} invalid={Boolean(errors?.position)}
                placeholder="Choose a position"
                options={POSITION_VALUES.map((p) => ({ value: p, label: POSITION_LABELS[p], description: POSITION_HELP[p] }))}
              />
              <FieldError errors={errors?.position?.map((message) => ({ message }))} />
            </Field>
            <FieldText name="phone" label="Phone" type="tel" autoComplete="tel" errors={errors} defaultValue={v.phone} />
            <FieldText
              name="email" label="Email" type="email" autoComplete="email" errors={errors} defaultValue={v.email}
              description="Optional. For contact only: mechanics do not sign in. Each email can belong to one employee."
            />
            <DateField name="hireDate" label="Hire date" errors={errors} defaultValue={v.hireDate} />
            <FieldText
              name="dailyRate" label="Daily rate (PHP)" inputMode="decimal" errors={errors} defaultValue={v.dailyRate}
              description="Optional. Only Admin and Service Admin see pay rates."
            />
          </div>
        </FieldGroup>
      </SectionCard>

      {mechanic ? (
        <SectionCard title="Status" icon={CircleCheck}>
          <div className="flex items-center gap-3">
            <Switch key={round} id="isActive" name="isActive" defaultChecked={isActive} />
            <label htmlFor="isActive" className="text-sm font-medium">Active</label>
          </div>
          <p className="text-sm text-muted-foreground">
            Switch off a mechanic who has left or is on long leave. They stay in the records and the history.
          </p>
        </SectionCard>
      ) : null}

      {state && !state.ok && !errors ? (
        <p role="alert" className="text-sm text-destructive">{state.error}</p>
      ) : null}

      <div className="flex gap-2">
        <Button type="submit" disabled={pending}>
          {pending ? <Spinner /> : null}
          {pending ? "Saving…" : mechanic ? "Save changes" : "Add mechanic"}
        </Button>
        <Button asChild variant="outline"><Link href="/mechanics">Cancel</Link></Button>
      </div>
    </form>
  )
}
