"use client"

import Link from "next/link"
import { useActionState, useState } from "react"
import { FileText, Paperclip, Receipt, Undo2, X } from "lucide-react"
import { toast } from "sonner"
import { AttachmentPicker } from "@/components/layout/attachment-picker"
import { DateField } from "@/components/layout/date-field"
import { FieldText, FieldTextarea } from "@/components/layout/field-text"
import { IconTooltip } from "@/components/layout/icon-tooltip"
import { SearchSelectField } from "@/components/layout/search-select-field"
import { SectionCard } from "@/components/layout/section-card"
import { SelectField } from "@/components/layout/select-field"
import { useFocusFirstError } from "@/components/layout/use-focus-first-error"
import { useSuccessToast } from "@/components/layout/use-success-toast"
import { Button } from "@/components/ui/button"
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Spinner } from "@/components/ui/spinner"
import { OrderMechanics } from "@/features/scheduler/components/order-mechanics"
import { saveExpenseFiles, useExpenseFiles } from "@/features/expenses/components/use-expense-files"
import { createExpense, updateExpense } from "@/features/expenses/expenses.actions"
import type { ExpenseDetails, FormOptions } from "@/features/expenses/expenses.queries"
import { CATEGORY_LABELS, EXPENSE_CATEGORIES, OVERTIME, overtimeAmount } from "@/features/expenses/expenses.schema"
import type { ActionResult, Saved } from "@/lib/action-result"
import { formatMoney } from "@/lib/format"

const readable = (bytes: number) => (bytes >= 1024 * 1024 ? `${(bytes / (1024 * 1024)).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`)

/**
 * One form for adding and editing a pending expense. Pass `expense` to edit. Status is not a field: it changes only through
 * the workflow buttons. Receipts are chosen here too, and nothing reaches the cloud until Save: new files are shrunk and kept
 * in the browser, files to remove are only marked, and Save then saves the expense, uploads the new files and removes the marked ones.
 */
export function ExpenseForm({
  expense, options, defaultDate, defaultRepairOrderId, lockRepairOrder, nextHref, cancelHref,
}: {
  expense?: ExpenseDetails
  options: FormOptions
  defaultDate: string
  defaultRepairOrderId?: string
  /** Adding from a repair order's own page: the repair order is fixed (shown, not chosen). */
  lockRepairOrder?: boolean
  /** Where to go after saving; the default is the expense's own page. The repair order page uses its own address, so its window closes. */
  nextHref?: string
  cancelHref: string
}) {
  const { files, removeIds, remaining, addFiles, dropFile, toggleRemove, reset } = useExpenseFiles(expense?.attachments ?? [])
  const [stage, setStage] = useState<"saving" | "uploading" | null>(null)

  async function submit(prev: ActionResult<Saved> | null, formData: FormData): Promise<ActionResult<Saved>> {
    setStage("saving")
    // The expense is saved first. If it is refused (a missing field, say), nothing is uploaded or removed.
    const result = expense ? await updateExpense(prev, formData) : await createExpense(prev, formData)
    if (!result.ok) {
      setStage(null)
      return result
    }
    const id = expense ? expense.id : (result.data as Saved & { id: string }).id
    const problems = files.length || removeIds.length ? await saveExpenseFiles(id, files, removeIds, () => setStage("uploading")) : []
    setStage(null)
    // The expense is saved, so the files that waited for Save are done with. Next keeps a page you left mounted, so without this the
    // same files would still be listed the next time Add expense is opened.
    reset()
    if (problems.length) {
      problems.forEach((message) => toast.error(message))
      return { ok: true, data: { message: `${result.data.message.replace(/\.$/, "")}, but some file changes failed. Open it to check the files.`, next: nextHref ?? result.data.next } }
    }
    return { ok: true, data: { message: result.data.message, next: nextHref ?? result.data.next } }
  }

  const [state, action, pending] = useActionState(submit, null)
  const formRef = useFocusFirstError(state)
  useSuccessToast(state, (saved) => saved)
  const errors = state && !state.ok ? state.fieldErrors : undefined
  const typed = state && !state.ok ? state.values : undefined

  const v: Record<string, string> = typed ?? {
    expenseDate: expense?.expenseDate ?? defaultDate,
    category: expense?.category ?? "",
    amount: expense ? String(expense.amount) : "",
    description: expense?.description ?? "",
    mechanicId: expense?.mechanicId ?? "",
    hours: expense?.overtime ? String(expense.overtime.hours) : "",
  }
  const [repairOrderId, setRepairOrderId] = useState(typed?.repairOrderId ?? expense?.repairOrderId ?? defaultRepairOrderId ?? "")
  // Kept in state so the "What is it?" box can appear. The dropdown reports an empty value when React resets the form after a refused save; the category is required and cannot be cleared by hand, so an empty report is ignored.
  const [category, setCategory] = useState(v.category)
  const isOther = category === "other"
  const isOvertime = category === "overtime"
  const [mechanicId, setMechanicId] = useState(v.mechanicId)
  const [hours, setHours] = useState(v.hours)
  const mechanic = options.mechanics?.find((m) => m.id === mechanicId)
  // Editing keeps the rate that was used, unless the overtime moves to another mechanic (the database does the same).
  const rate = expense?.overtime && expense.mechanicId === mechanicId ? expense.overtime.dailyRate : (mechanic?.dailyRate ?? null)
  const overtime = rate !== null && Number(hours) > 0 && Number(hours) <= OVERTIME.maxHours ? overtimeAmount(rate, Number(hours)) : null
  // An overtime expense stays overtime (delete it and add another instead); only Admin and Service Admin can add one.
  const categories = expense?.category === "overtime" ? (["overtime"] as const) : EXPENSE_CATEGORIES.filter((c) => c !== "overtime" || options.mechanics)

  return (
    <form ref={formRef} action={action} className="max-w-2xl space-y-6" noValidate>
      {expense ? <input type="hidden" name="id" value={expense.id} /> : null}

      <SectionCard title="Expense" icon={Receipt}>
        <FieldGroup>
          <div className="grid gap-5 sm:grid-cols-2">
            <DateField name="expenseDate" label="Date" errors={errors} defaultValue={v.expenseDate} required />
            <Field data-invalid={Boolean(errors?.category)}>
              <FieldLabel htmlFor="category">Category<span className="text-destructive"> *</span></FieldLabel>
              <SelectField
                id="category" name="category" value={category} onValueChange={(c) => { if (c) setCategory(c) }} placeholder="Choose the category" invalid={Boolean(errors?.category)}
                options={categories.map((c) => ({ value: c, label: CATEGORY_LABELS[c] }))}
              />
              <FieldError errors={errors?.category?.map((message) => ({ message }))} />
            </Field>
            {isOther ? (
              // The category is the catch-all, so ask what it is. It is saved as the description and shows under "Other" in the lists.
              <div className="sm:col-span-2">
                <FieldText
                  name="description" label="What is it?" errors={errors} defaultValue={v.description} required
                  description="Because the category is Other, say what this expense is, for example “Electricity” or “Office supplies”."
                />
              </div>
            ) : null}
            {isOvertime ? (
              <>
                <Field data-invalid={Boolean(errors?.mechanicId)}>
                  <FieldLabel htmlFor="mechanicId">Mechanic<span className="text-destructive"> *</span></FieldLabel>
                  <SearchSelectField
                    id="mechanicId" name="mechanicId" value={mechanicId} onValueChange={setMechanicId} invalid={Boolean(errors?.mechanicId)}
                    placeholder="Choose the mechanic" emptyText="No mechanic matches."
                    options={(options.mechanics ?? []).map((m) => ({ value: m.id, label: m.name, description: m.dailyRate === null ? "No daily rate" : `${formatMoney(m.dailyRate)} a day` }))}
                  />
                  {mechanic && rate === null ? (
                    <FieldDescription>
                      No daily rate yet. <Link href={`/mechanics/${mechanic.id}/edit`} className="underline underline-offset-4">Add it on their record</Link> first.
                    </FieldDescription>
                  ) : null}
                  <FieldError errors={errors?.mechanicId?.map((message) => ({ message }))} />
                </Field>
                <FieldText name="hours" label="Overtime hours" inputMode="decimal" errors={errors} defaultValue={v.hours} onValueChange={setHours} required />
                <div className="sm:col-span-2" aria-live="polite">
                  <p className="text-sm font-semibold text-primary">Amount</p>
                  <p className="text-lg font-semibold tabular-nums">{overtime === null ? "—" : formatMoney(overtime)}</p>
                  <p className="text-sm text-muted-foreground">
                    {rate !== null ? `${formatMoney(rate)} a day ÷ ${OVERTIME.hoursPerDay} × ${hours || "0"} h × ${OVERTIME.premium}` : "Daily rate ÷ 8 × hours × 1.25. Choose the mechanic and type the hours."}
                  </p>
                </div>
              </>
            ) : (
              <FieldText name="amount" label="Amount (₱)" inputMode="decimal" errors={errors} defaultValue={v.amount} required />
            )}
            {lockRepairOrder ? (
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
                <FieldLabel htmlFor="repairOrderId">Repair order</FieldLabel>
                <SearchSelectField
                  id="repairOrderId" name="repairOrderId" value={repairOrderId} onValueChange={setRepairOrderId}
                  placeholder="Shop overhead (no repair order)" emptyLabel="Shop overhead (no repair order)" emptyText="No repair order matches."
                  invalid={Boolean(errors?.repairOrderId)}
                  options={options.repairOrders.map((o) => ({ value: o.id, label: o.roNo, description: o.customerName }))}
                />
                <FieldDescription>Leave it blank for a cost of the shop, such as electricity or tools.</FieldDescription>
                <FieldError errors={errors?.repairOrderId?.map((message) => ({ message }))} />
              </Field>
            )}
            {repairOrderId ? (
              <div className="sm:col-span-2">
                <OrderMechanics repairOrderId={repairOrderId} />
              </div>
            ) : null}
            {isOther ? null : (
              <div className="sm:col-span-2">
                <FieldTextarea name="description" label="Description" errors={errors} defaultValue={v.description} rows={2} />
              </div>
            )}
          </div>
        </FieldGroup>
      </SectionCard>

      <SectionCard title="Receipts and files" icon={Paperclip}>
        <div className="space-y-4">
          {(expense?.attachments.length ?? 0) > 0 || files.length ? (
            <ul className="space-y-2">
              {(expense?.attachments ?? []).map((file) => {
                const marked = removeIds.includes(file.id)
                return (
                  <li key={file.id} className="flex items-center gap-3 rounded-md border p-2">
                    <FileText className="size-5 shrink-0 text-muted-foreground" aria-hidden />
                    <div className="min-w-0 flex-1">
                      <p className={`truncate text-sm font-medium ${marked ? "text-muted-foreground line-through" : ""}`}>{file.fileName}</p>
                      <p className="text-xs text-muted-foreground">{marked ? "Will be removed when you save" : `${readable(file.sizeBytes)} · saved`}</p>
                    </div>
                    <IconTooltip label={marked ? "Keep it" : "Remove"}>
                      <Button
                        type="button" variant="ghost" size="icon" disabled={pending}
                        aria-label={marked ? `Keep ${file.fileName}` : `Remove ${file.fileName}`}
                        onClick={() => toggleRemove(file.id)}
                      >
                        {marked ? <Undo2 /> : <X />}
                      </Button>
                    </IconTooltip>
                  </li>
                )
              })}
              {files.map(({ file, originalBytes }, index) => (
                <li key={`${file.name}-${index}`} className="flex items-center gap-3 rounded-md border border-dashed p-2">
                  <FileText className="size-5 shrink-0 text-muted-foreground" aria-hidden />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{file.name}</p>
                    <p className="text-xs text-muted-foreground">
                      {file.size < originalBytes ? `${readable(originalBytes)} shrunk to ${readable(file.size)}` : readable(file.size)} · will be added when you save
                    </p>
                  </div>
                  <IconTooltip label="Remove">
                    <Button type="button" variant="ghost" size="icon" aria-label={`Remove ${file.name}`} disabled={pending} onClick={() => dropFile(index)}>
                      <X />
                    </Button>
                  </IconTooltip>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted-foreground">Optional. Add a photo of the receipt or a PDF.</p>
          )}
          <AttachmentPicker onPrepared={addFiles} remaining={remaining} disabled={pending} />
          <p className="text-sm text-muted-foreground">Nothing is sent until you save. Photos are shrunk first. Up to 5 files, a PDF at most 5 MB.</p>
        </div>
      </SectionCard>

      {state && !state.ok && !errors ? <p role="alert" className="text-sm text-destructive">{state.error}</p> : null}

      <div className="flex flex-col gap-2 sm:flex-row">
        <Button type="submit" disabled={pending}>
          {pending ? <Spinner /> : null}
          {pending ? (stage === "uploading" ? "Uploading files…" : "Saving…") : expense ? "Save changes" : "Add expense"}
        </Button>
        <Button asChild variant="outline"><Link href={cancelHref}>Cancel</Link></Button>
      </div>
    </form>
  )
}
