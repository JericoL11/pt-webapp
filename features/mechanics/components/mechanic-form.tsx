"use client"

import { SectionCard } from "@/components/layout/section-card"
import { CircleCheck, Wrench } from "lucide-react"
import Link from "next/link"
import { useActionState, useState } from "react"
import { FieldText } from "@/components/layout/field-text"
import { useResultKey } from "@/components/layout/use-result-key"
import { useFocusFirstError } from "@/components/layout/use-focus-first-error"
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
export function MechanicForm({ mechanic, cancelHref }: { mechanic?: MechanicDetails; cancelHref: string }) {
  const [state, action, pending] = useActionState(mechanic ? updateMechanic : createMechanic, null)
  const formRef = useFocusFirstError(state)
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
    dailyRate: mechanic?.dailyRate ?? "",
  }
  // Kept in state: the dropdown reports an empty value when React resets the form after a refused save. The position is required and
  // cannot be cleared by hand, so an empty report is ignored.
  const [position, setPosition] = useState(v.position)
  const isActive = typed ? typed.isActive === "on" : (mechanic?.isActive ?? true)

  return (
    <form ref={formRef} action={action} className="max-w-2xl space-y-6" noValidate>
      {mechanic ? <input type="hidden" name="id" value={mechanic.id} /> : null}

      <SectionCard title={mechanic ? `Mechanic ${mechanic.employeeNo}` : "Mechanic or helper"} icon={Wrench}>
        <FieldGroup>
          <div className="grid gap-5 sm:grid-cols-2">
            <FieldText name="firstName" label="First name" errors={errors} defaultValue={v.firstName} required />
            <FieldText name="lastName" label="Last name" errors={errors} defaultValue={v.lastName} required />
            <Field data-invalid={Boolean(errors?.position)}>
              <FieldLabel htmlFor="position">Position<span className="text-destructive"> *</span></FieldLabel>
              <SelectField
                id="position" name="position" value={position} onValueChange={(p) => { if (p) setPosition(p) }} invalid={Boolean(errors?.position)}
                placeholder="Choose a position"
                options={POSITION_VALUES.map((p) => ({ value: p, label: POSITION_LABELS[p], description: POSITION_HELP[p] }))}
              />
              <FieldError errors={errors?.position?.map((message) => ({ message }))} />
            </Field>
            <FieldText name="phone" label="Phone" type="tel" inputMode="numeric" maxDigits={11} autoComplete="tel" errors={errors} defaultValue={v.phone} description="11 digits starting with 09, like 09171234567." />
            <FieldText
              name="email" label="Email" type="email" autoComplete="email" errors={errors} defaultValue={v.email}
              description="Optional. Each email can belong to one employee."
            />
            <FieldText
              name="dailyRate" label="Daily rate (₱)" inputMode="decimal" errors={errors} defaultValue={v.dailyRate}
              description="Optional. Pay for one day of work. Only Admin and Service Admin can see it."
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
        <Button asChild variant="outline"><Link href={cancelHref}>Cancel</Link></Button>
      </div>
    </form>
  )
}
