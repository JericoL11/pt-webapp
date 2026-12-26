"use client"

import { SectionCard } from "@/components/layout/section-card"
import { Building2, Star, Users } from "lucide-react"
import Link from "next/link"
import { useActionState } from "react"
import { FieldText, FieldTextarea } from "@/components/layout/field-text"
import { useResultKey } from "@/components/layout/use-result-key"
import { useFocusFirstError } from "@/components/layout/use-focus-first-error"
import { useSuccessToast } from "@/components/layout/use-success-toast"
import { Button } from "@/components/ui/button"
import { FieldGroup } from "@/components/ui/field"
import { Spinner } from "@/components/ui/spinner"
import { Switch } from "@/components/ui/switch"
import { type ContactInput, ContactsField } from "@/features/customers/components/contacts-field"
import { createCustomer, updateCustomer } from "@/features/customers/customers.actions"
import type { CustomerDetails } from "@/features/customers/customers.queries"

/**
 * One form for adding and editing a customer (on its own page to add, in a window to edit). Pass `customer` to edit.
 * The VIP switch only appears for roles that may set it; the server and the database check again.
 */
export function CustomerForm({
  customer, canSetVip, cancelHref,
}: {
  customer?: Pick<CustomerDetails, "id" | "name" | "tin" | "contacts" | "phone" | "email" | "address" | "isVip">
  canSetVip: boolean
  cancelHref: string
}) {
  const [state, action, pending] = useActionState(customer ? updateCustomer : createCustomer, null)
  const formRef = useFocusFirstError(state)
  useSuccessToast(state, (saved) => saved)
  const errors = state && !state.ok ? state.fieldErrors : undefined
  const typed = state && !state.ok ? state.values : undefined

  const v: Record<string, string> = typed ?? {
    name: customer?.name ?? "",
    tin: customer?.tin ?? "",
    phone: customer?.phone ?? "",
    email: customer?.email ?? "",
    address: customer?.address ?? "",
  }
  const contacts: ContactInput[] = typed
    ? JSON.parse(typed.contacts || "[]")
    : (customer?.contacts ?? []).map((c) => ({ id: c.id, position: c.position ?? "", name: c.name, phone: c.phone ?? "", isMain: c.isMain }))
  const isVip = typed ? typed.isVip === "on" : (customer?.isVip ?? false)
  const round = useResultKey(state)

  return (
    <form ref={formRef} action={action} className="max-w-2xl space-y-6" noValidate>
      {customer ? <input type="hidden" name="id" value={customer.id} /> : null}

      <SectionCard title="Customer" icon={Building2}>
        <FieldGroup>
          <div className="grid gap-5 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <FieldText name="name" label="Customer name" errors={errors} defaultValue={v.name} required description="The company or person you service." />
            </div>
            <FieldText name="tin" label="TIN number" errors={errors} defaultValue={v.tin} />
            <FieldText name="phone" label="Phone" type="tel" inputMode="numeric" maxDigits={11} autoComplete="tel" errors={errors} defaultValue={v.phone} description="11 digits starting with 09, like 09171234567." />
            <div className="sm:col-span-2">
              <FieldText name="email" label="Email" type="email" autoComplete="email" errors={errors} defaultValue={v.email} />
            </div>
            <div className="sm:col-span-2">
              <FieldTextarea name="address" label="Address" errors={errors} defaultValue={v.address} />
            </div>
          </div>
        </FieldGroup>
      </SectionCard>

      <SectionCard title="Contact persons" icon={Users}>
        <ContactsField defaultValue={contacts} errors={errors} />
      </SectionCard>

      {canSetVip ? (
        <SectionCard title="VIP" icon={Star}>
          <div className="flex items-center gap-3">
            <Switch key={round} id="isVip" name="isVip" defaultChecked={isVip} />
            <label htmlFor="isVip" className="text-sm font-medium">VIP customer</label>
          </div>
          <p className="text-sm text-muted-foreground">
            VIP customers show a ★ VIP badge everywhere and can be filtered. Only Admin and Service Admin can change this.
          </p>
        </SectionCard>
      ) : null}

      {state && !state.ok && !errors ? (
        <p role="alert" className="text-sm text-destructive">{state.error}</p>
      ) : null}

      <div className="flex gap-2">
        <Button type="submit" disabled={pending}>
          {pending ? <Spinner /> : null}
          {pending ? "Saving…" : customer ? "Save changes" : "Add customer"}
        </Button>
        <Button asChild variant="outline"><Link href={cancelHref}>Cancel</Link></Button>
      </div>
    </form>
  )
}
