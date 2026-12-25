"use client"

import Link from "next/link"
import { useActionState, useEffect, useState } from "react"
import { DateField } from "@/components/layout/date-field"
import { FieldText, FieldTextarea } from "@/components/layout/field-text"
import { MultiSelectField } from "@/components/layout/multi-select-field"
import { SearchSelectField } from "@/components/layout/search-select-field"
import { SelectField } from "@/components/layout/select-field"
import { VipStar } from "@/components/layout/vip-badge"
import { useResultKey } from "@/components/layout/use-result-key"
import { useFocusFirstError } from "@/components/layout/use-focus-first-error"
import { useSuccessToast } from "@/components/layout/use-success-toast"
import { Button } from "@/components/ui/button"
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Label } from "@/components/ui/label"
import { Spinner } from "@/components/ui/spinner"
import { createTasks, loadBusyEmployees, updateTask } from "@/features/scheduler/scheduler.actions"
import type { FormOptions, TaskDetails } from "@/features/scheduler/scheduler.queries"
import { TIME_OPTIONS } from "@/features/scheduler/scheduler.schema"
import type { ActionResult, Saved } from "@/lib/action-result"

export type TaskDefaults = { date: string; employeeId?: string; repairOrderId?: string }

/**
 * One form for adding and editing a task, shown in a window. Adding can choose several employees (one task is made for each);
 * editing changes one task, so it has a single employee. Status is not a field: it changes only through the workflow buttons.
 */
export function TaskForm({
  task, options, defaults, lockRepairOrder, nextHref, cancelHref,
}: {
  task?: TaskDetails
  options: FormOptions
  defaults: TaskDefaults
  /** Adding from a repair order's own page: the order is fixed (shown, not chosen). */
  lockRepairOrder?: boolean
  /** Where to go after saving, so the window closes on the page it was opened from. */
  nextHref: string
  cancelHref: string
}) {
  async function submit(prev: ActionResult<Saved> | null, formData: FormData): Promise<ActionResult<Saved>> {
    const result = task ? await updateTask(prev, formData) : await createTasks(prev, formData)
    return result.ok ? { ok: true, data: { message: result.data.message, next: nextHref } } : result
  }
  const [state, action, pending] = useActionState(submit, null)
  const formRef = useFocusFirstError(state)
  useSuccessToast(state, (saved) => saved)
  const errors = state && !state.ok ? state.fieldErrors : undefined
  const typed = state && !state.ok ? state.values : undefined

  const v: Record<string, string> = typed ?? {
    taskDate: task?.taskDate ?? defaults.date,
    startTime: task?.startTime ?? "",
    endTime: task?.endTime ?? "",
    title: task?.title ?? "",
    location: task?.location ?? "",
    notes: task?.notes ?? "",
  }
  const [employeeId, setEmployeeId] = useState(typed?.employeeId ?? task?.employeeId ?? defaults.employeeId ?? "")
  const [repairOrderId, setRepairOrderId] = useState(typed?.repairOrderId ?? task?.repairOrderId ?? defaults.repairOrderId ?? "")
  const [customerId, setCustomerId] = useState(typed?.customerId ?? task?.customerId ?? "")
  // What the task is for. From a repair order's page it is always that order; otherwise the person chooses.
  const [kind, setKind] = useState<"repair_order" | "other">(
    lockRepairOrder ? "repair_order" : (typed?.kind ?? (task?.repairOrderId || defaults.repairOrderId ? "repair_order" : "other")) === "repair_order" ? "repair_order" : "other",
  )
  const kindKey = useResultKey(state)
  const picked = typed?.employeeIds ? typed.employeeIds.split(",").filter(Boolean) : defaults.employeeId ? [defaults.employeeId] : []

  // Adding: only the people who are free on the chosen date are offered (editing keeps the whole list, since the task already has its person).
  const [date, setDate] = useState(v.taskDate)
  const [busy, setBusy] = useState<{ date: string; ids: Set<string> } | null>(null)
  useEffect(() => {
    if (task || !date) return
    let stale = false
    void loadBusyEmployees(date).then((r) => {
      if (!stale && r.ok) setBusy({ date, ids: new Set(r.ids) })
    })
    return () => { stale = true }
  }, [date, task])
  const checking = !task && Boolean(date) && busy?.date !== date
  const hidden = !task && busy?.date === date ? busy.ids : null
  // A repair order task is for mechanics and helpers (field staff) only; a simple schedule or appointment can be for anyone.
  const forOrder = kind === "repair_order"
  const everyone = options.employees.filter((e) => !forOrder || e.type === "field").map((e) => ({ value: e.id, label: e.name, description: e.detail }))
  const people = hidden ? everyone.filter((p) => !hidden.has(p.value)) : everyone
  const hiddenCount = everyone.length - people.length
  const whoText = forOrder ? "mechanics and helpers" : "people"

  return (
    <form ref={formRef} action={action} className="space-y-5" noValidate>
      {task ? <input type="hidden" name="id" value={task.id} /> : null}
      <FieldGroup>
        <div className="grid gap-5 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <DateField name="taskDate" label="Date" errors={errors} defaultValue={v.taskDate} required onValueChange={setDate} />
          </div>
          <Field data-invalid={Boolean(errors?.startTime)}>
            <FieldLabel htmlFor="startTime">Start time</FieldLabel>
            <SelectField id="startTime" name="startTime" defaultValue={v.startTime} emptyLabel="No time (all day)" options={TIME_OPTIONS} invalid={Boolean(errors?.startTime)} />
            <FieldError errors={errors?.startTime?.map((message) => ({ message }))} />
          </Field>
          <Field data-invalid={Boolean(errors?.endTime)}>
            <FieldLabel htmlFor="endTime">End time</FieldLabel>
            <SelectField id="endTime" name="endTime" defaultValue={v.endTime} emptyLabel="No end time" options={TIME_OPTIONS} invalid={Boolean(errors?.endTime)} />
            <FieldError errors={errors?.endTime?.map((message) => ({ message }))} />
          </Field>

          {/* What the task is for comes first, because it decides who can be chosen: a repair order task is for mechanics and helpers only. */}
          <div className="sm:col-span-2">
            <Field>
              <FieldLabel>This is for</FieldLabel>
              {/* Plain radio inputs (named, so the choice is posted). A new key after each result keeps the choice after a failed save,
                  because React resets the form and a radio would snap back to the one it first mounted with. */}
              <div key={kindKey} role="radiogroup" aria-label="This is for" className="grid gap-1">
                {([["other", "A simple schedule or appointment"], ["repair_order", "A repair order"]] as const).map(([value, text]) => (
                  <Label key={value} className="flex min-h-10 cursor-pointer items-center gap-2 font-normal">
                    <input
                      type="radio" name="kind" id={value === "other" ? "kind-other" : "kind-ro"} value={value}
                      defaultChecked={kind === value} onChange={() => setKind(value)}
                      className="size-4 shrink-0 accent-primary"
                    />
                    {text}
                  </Label>
                ))}
              </div>
            </Field>
          </div>
          {kind === "repair_order" ? (
            <div className="sm:col-span-2">
              {lockRepairOrder ? (
                // Opened from a repair order's own page: the order is that one, so it is shown, not chosen.
                <Field>
                  <FieldLabel>Repair order</FieldLabel>
                  <input type="hidden" name="repairOrderId" value={repairOrderId} />
                  {(() => {
                    const ro = options.repairOrders.find((o) => o.id === repairOrderId)
                    return <p className="flex h-10 items-center text-sm font-medium">{ro ? `${ro.roNo} · ${ro.customerName}` : "This repair order"}</p>
                  })()}
                  <FieldError errors={errors?.repairOrderId?.map((message) => ({ message }))} />
                </Field>
              ) : (
                <Field data-invalid={Boolean(errors?.repairOrderId)}>
                  <FieldLabel htmlFor="repairOrderId">Repair order<span className="text-destructive"> *</span></FieldLabel>
                  <SearchSelectField
                    id="repairOrderId" name="repairOrderId" value={repairOrderId} onValueChange={setRepairOrderId}
                    placeholder="Choose the repair order" emptyText="No repair order matches."
                    invalid={Boolean(errors?.repairOrderId)}
                    options={options.repairOrders.map((o) => ({ value: o.id, label: o.roNo, description: o.customerName }))}
                  />
                  <FieldDescription>Only repair orders that are still pending are listed.</FieldDescription>
                  <FieldError errors={errors?.repairOrderId?.map((message) => ({ message }))} />
                </Field>
              )}
            </div>
          ) : (
            <div className="sm:col-span-2">
              <Field data-invalid={Boolean(errors?.customerId)}>
                <FieldLabel htmlFor="customerId">Customer</FieldLabel>
                <SearchSelectField
                  id="customerId" name="customerId" value={customerId} onValueChange={setCustomerId}
                  placeholder="No customer" emptyLabel="No customer" emptyText="No customer matches."
                  invalid={Boolean(errors?.customerId)}
                  options={options.customers.map((c) => ({ value: c.id, label: c.name, icon: c.isVip ? <VipStar /> : undefined, keywords: c.isVip ? "VIP" : undefined }))}
                />
                <FieldDescription>Optional. Choose one if this schedule or appointment is for a customer.</FieldDescription>
                <FieldError errors={errors?.customerId?.map((message) => ({ message }))} />
              </Field>
            </div>
          )}

          <div className="sm:col-span-2">
            {task ? (
              <Field data-invalid={Boolean(errors?.employeeId)}>
                <FieldLabel htmlFor="employeeId">Employee<span className="text-destructive"> *</span></FieldLabel>
                <SearchSelectField
                  id="employeeId" name="employeeId" value={employeeId} onValueChange={setEmployeeId} placeholder="Choose the employee"
                  emptyText="No employee matches." invalid={Boolean(errors?.employeeId)}
                  options={people.some((p) => p.value === task.employeeId) ? people : [...people, { value: task.employeeId, label: task.employeeName, description: forOrder ? "Not a mechanic or helper" : "No longer active" }]}
                />
                <FieldError errors={errors?.employeeId?.map((message) => ({ message }))} />
              </Field>
            ) : (
              <MultiSelectField
                name="employeeIds" label="Employees" errors={errors} defaultValue={picked}
                placeholder="Choose who does this task" emptyText="No employee matches." options={people}
                description={
                  checking ? "Checking who is free on this day…"
                  : hiddenCount > 0 ? `Only ${whoText} who are free on this day are listed (${hiddenCount} already ${hiddenCount === 1 ? "has" : "have"} a task). Search by name or number; choose more than one to give each the same task.`
                  : forOrder ? "Only mechanics and helpers are listed. Search by name or number; choose more than one to give each the same task."
                  : "Search by name or number. Choose more than one to give each of them the same task."
                }
              />
            )}
          </div>
          <div className="sm:col-span-2">
            <FieldText name="title" label={kind === "repair_order" ? "Task" : "Title"} errors={errors} defaultValue={v.title} required
              description={kind === "repair_order" ? "What needs to be done, for example “Replace hydraulic hose”." : "For example “Delivery to Mandaue” or “Supplier meeting”."} />
          </div>
          <div className="sm:col-span-2">
            <FieldText name="location" label="Where" errors={errors} defaultValue={v.location} description="Optional. The shop, or the customer's yard." />
          </div>
          <div className="sm:col-span-2">
            <FieldTextarea name="notes" label="Notes" errors={errors} defaultValue={v.notes} rows={3} />
          </div>
        </div>
      </FieldGroup>

      {state && !state.ok && !errors ? <p role="alert" className="text-sm text-destructive">{state.error}</p> : null}

      <div className="flex flex-col gap-2 sm:flex-row">
        <Button type="submit" disabled={pending}>
          {pending ? <Spinner /> : null}
          {pending ? "Saving…" : task ? "Save changes" : "Add task"}
        </Button>
        <Button asChild variant="outline"><Link href={cancelHref}>Cancel</Link></Button>
      </div>
    </form>
  )
}
