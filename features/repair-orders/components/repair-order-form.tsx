"use client"

import { SectionCard } from "@/components/layout/section-card"
import { Banknote, ClipboardList, StickyNote } from "lucide-react"
import Link from "next/link"
import { useActionState, useState } from "react"
import { DateField } from "@/components/layout/date-field"
import { FieldText, FieldTextarea } from "@/components/layout/field-text"
import { SearchSelectField } from "@/components/layout/search-select-field"
import { useSuccessToast } from "@/components/layout/use-success-toast"
import { VipStar } from "@/components/layout/vip-badge"
import { Button } from "@/components/ui/button"
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Spinner } from "@/components/ui/spinner"
import { Switch } from "@/components/ui/switch"
import { createRepairOrder, updateRepairOrder } from "@/features/repair-orders/repair-orders.actions"
import { AvailableMechanics } from "@/features/scheduler/components/available-mechanics"
import { formatDate } from "@/lib/format"
import type { FormOptions, RepairOrderDetails } from "@/features/repair-orders/repair-orders.queries"

/**
 * One form for adding and editing a pending repair order. Pass `order` to edit. Status and payment status are not
 * fields: they change only through the workflow buttons and the payments. Overtime (a cost) shows only when `canSeeCosts`.
 */
export function RepairOrderForm({
  order, options, canSeeCosts, showAvailability, defaultDate, defaultCustomerId, cancelHref,
}: {
  order?: RepairOrderDetails
  options: FormOptions
  canSeeCosts: boolean
  /** Back office: show who is open for scheduling on the chosen date, beside the form. */
  showAvailability: boolean
  /** Today in Manila, for a new order. */
  defaultDate: string
  defaultCustomerId?: string
  cancelHref: string
}) {
  const [state, action, pending] = useActionState(order ? updateRepairOrder : createRepairOrder, null)
  useSuccessToast(state, (saved) => saved)
  const errors = state && !state.ok ? state.fieldErrors : undefined
  const typed = state && !state.ok ? state.values : undefined

  const money = (n: number | null | undefined) => (n ? String(n) : "")
  const v: Record<string, string> = typed ?? {
    roNo: order?.roNo ?? "",
    roDate: order?.roDate ?? defaultDate,
    docNo: order?.docNo ?? "",
    reportedProblem: order?.reportedProblem ?? "",
    scopeOfRepair: order?.scopeOfRepair ?? "",
    laborCharge: money(order?.laborCharge),
    mobilization: money(order?.mobilization),
    miscellaneous: money(order?.miscellaneous),
    mechanicOvertime: money(order?.mechanicOvertime),
    remarks: order?.remarks ?? "",
  }

  const [customerId, setCustomerId] = useState(typed?.customerId ?? order?.customerId ?? defaultCustomerId ?? "")
  const [vehicleId, setVehicleId] = useState(typed?.vehicleId ?? order?.vehicleId ?? "")
  const [roDate, setRoDate] = useState(v.roDate)
  // Mechanics ticked in the panel beside the form (a new order only): they are scheduled on the order's date when it is saved.
  const [picked, setPicked] = useState<string[]>(typed?.mechanicIds ? typed.mechanicIds.split(",").filter(Boolean) : [])
  // Warranty follows the vehicle and the date of the order. It is set when either changes (in the handlers, not an effect),
  // so it can still be switched by hand afterwards. It is a controlled Switch, so a failed submit keeps it.
  const [isWarranty, setIsWarranty] = useState(typed ? typed.isWarranty === "on" : (order?.isWarranty ?? false))
  const vehicles = options.vehicles.filter((x) => x.customerId === customerId)
  const warrantyUntilOf = (id: string) => options.vehicles.find((x) => x.id === id)?.warrantyUntil ?? null
  const coveredOn = (id: string, date: string) => { const until = warrantyUntilOf(id); return Boolean(until && date && until >= date) }
  const warrantyUntil = warrantyUntilOf(vehicleId)
  const vehicle = options.vehicles.find((x) => x.id === vehicleId)

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,42rem)_minmax(0,22rem)] lg:items-start">
    <form action={action} className="max-w-2xl space-y-6" noValidate>
      {order ? <input type="hidden" name="id" value={order.id} /> : null}
      {!order && showAvailability ? picked.map((id) => <input key={id} type="hidden" name="mechanicIds" value={id} />) : null}

      <SectionCard title="Job" icon={ClipboardList}>
        <FieldGroup>
          <div className="grid gap-5 sm:grid-cols-2">
            <FieldText
              name="roNo" label="RO number" errors={errors} defaultValue={v.roNo} required autoComplete="off"
              description={order ? `Transaction ${order.transactionNo}.` : "From the paper repair order. The transaction number is given when you save."}
            />
            <DateField
              name="roDate" label="Date" errors={errors} defaultValue={v.roDate} required
              onValueChange={(next) => { setRoDate(next); setIsWarranty(coveredOn(vehicleId, next)) }}
            />
            <Field data-invalid={Boolean(errors?.customerId)}>
              <FieldLabel htmlFor="customerId">Customer<span className="text-destructive"> *</span></FieldLabel>
              <SearchSelectField
                id="customerId" name="customerId" value={customerId} placeholder="Choose the customer" invalid={Boolean(errors?.customerId)}
                options={options.customers.map((c) => ({ value: c.id, label: c.name, icon: c.isVip ? <VipStar /> : undefined, keywords: c.isVip ? "VIP" : undefined }))} emptyText="No customer matches."
                onValueChange={(next) => { setCustomerId(next); setVehicleId(""); setIsWarranty(false) }}
              />
              <FieldError errors={errors?.customerId?.map((message) => ({ message }))} />
            </Field>
            <Field data-invalid={Boolean(errors?.vehicleId)}>
              <FieldLabel htmlFor="vehicleId">Vehicle</FieldLabel>
              <SearchSelectField
                id="vehicleId" name="vehicleId" value={vehicleId} onValueChange={(next) => { setVehicleId(next); setIsWarranty(coveredOn(next, roDate)) }} invalid={Boolean(errors?.vehicleId)}
                placeholder={customerId ? "Choose the vehicle" : "Choose a customer first"} emptyLabel="No vehicle chosen" disabled={!customerId}
                emptyText="No vehicle matches."
                options={vehicles.map((x) => ({ value: x.id, label: x.label, description: x.detail ?? undefined, keywords: x.chassisNo ?? undefined }))}
              />
              {customerId && vehicles.length === 0 ? (
                <FieldDescription>
                  This customer has no vehicles yet. <Link href={`/customers/${customerId}?vehicle=new`} className="underline underline-offset-4">Add one on their page</Link>.
                </FieldDescription>
              ) : null}
              {vehicle ? (
                <FieldDescription>
                  {vehicle.chassisNo ? <>Chassis number: <span className="font-mono text-xs">{vehicle.chassisNo}</span></> : (
                    <>No chassis number yet. <Link href={`/customers/${customerId}?vehicle=${vehicle.id}`} className="underline underline-offset-4">Add it to the vehicle</Link>.</>
                  )}
                </FieldDescription>
              ) : null}
              <FieldError errors={errors?.vehicleId?.map((message) => ({ message }))} />
            </Field>
            <FieldText name="docNo" label="Document number" errors={errors} defaultValue={v.docNo} description="Any other reference number, if there is one." />
            <div className="sm:col-span-2">
              <FieldTextarea name="reportedProblem" label="Reported problem" errors={errors} defaultValue={v.reportedProblem} />
            </div>
            <div className="sm:col-span-2">
              <FieldTextarea name="scopeOfRepair" label="Scope of repair" errors={errors} defaultValue={v.scopeOfRepair} />
            </div>
          </div>
          <div className="space-y-1">
            <div className="flex items-center gap-3">
              <Switch id="isWarranty" name="isWarranty" checked={isWarranty} onCheckedChange={setIsWarranty} />
              <label htmlFor="isWarranty" className="text-sm font-medium">Warranty job</label>
            </div>
            {warrantyUntil ? (
              <p className="text-sm text-muted-foreground">
                This vehicle’s warranty runs until {formatDate(warrantyUntil)}. The switch follows the vehicle and the date.
              </p>
            ) : vehicleId ? (
              <p className="text-sm text-muted-foreground">This vehicle has no warranty date, so it is not set as a warranty job.</p>
            ) : null}
          </div>
        </FieldGroup>
      </SectionCard>

      <SectionCard title="Charges" icon={Banknote}>
        <FieldGroup>
          <div className="grid gap-5 sm:grid-cols-2">
            <FieldText name="laborCharge" label="Labor charge (₱)" inputMode="decimal" errors={errors} defaultValue={v.laborCharge} />
            <FieldText name="mobilization" label="Mobilization (₱)" inputMode="decimal" errors={errors} defaultValue={v.mobilization} />
            <FieldText name="miscellaneous" label="Miscellaneous (₱)" inputMode="decimal" errors={errors} defaultValue={v.miscellaneous} />
            {canSeeCosts ? (
              <FieldText name="mechanicOvertime" label="Mechanic overtime (₱)" inputMode="decimal" errors={errors} defaultValue={v.mechanicOvertime} description="A cost to the shop. It is not added to the quotation. Do not add the same overtime as an expense too." />
            ) : null}
          </div>
          <p className="text-sm text-muted-foreground">The total quotation is labor, mobilization and miscellaneous added together.</p>
        </FieldGroup>
      </SectionCard>

      <SectionCard title="Remarks" icon={StickyNote}>
        <FieldTextarea name="remarks" label="Remarks" errors={errors} defaultValue={v.remarks} />
      </SectionCard>

      {state && !state.ok && !errors ? (
        <p role="alert" className="text-sm text-destructive">{state.error}</p>
      ) : null}

      <div className="flex flex-col gap-2 sm:flex-row">
        <Button type="submit" disabled={pending}>
          {pending ? <Spinner /> : null}
          {pending ? "Saving…" : order ? "Save changes" : "Add repair order"}
        </Button>
        <Button asChild variant="outline"><Link href={cancelHref}>Cancel</Link></Button>
      </div>
    </form>
    {showAvailability ? <aside className="lg:sticky lg:top-4"><AvailableMechanics
      date={roDate} selectable={!order} selected={picked}
      onToggle={(id, on) => setPicked((p) => (on ? (p.includes(id) ? p : [...p, id]) : p.filter((x) => x !== id)))}
      onLoaded={(ids) => setPicked((p) => (p.every((id) => ids.includes(id)) ? p : p.filter((id) => ids.includes(id))))}
    /></aside> : null}
    </div>
  )
}
