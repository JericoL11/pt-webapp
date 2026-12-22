"use client"

import Link from "next/link"
import { useActionState, useState } from "react"
import { FileText, Paperclip, Receipt, X } from "lucide-react"
import { toast } from "sonner"
import { AttachmentPicker } from "@/components/layout/attachment-picker"
import { DateField } from "@/components/layout/date-field"
import { FieldText, FieldTextarea } from "@/components/layout/field-text"
import { IconTooltip } from "@/components/layout/icon-tooltip"
import { SearchSelectField } from "@/components/layout/search-select-field"
import { SectionCard } from "@/components/layout/section-card"
import { SelectField } from "@/components/layout/select-field"
import { useSuccessToast } from "@/components/layout/use-success-toast"
import { Button } from "@/components/ui/button"
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Spinner } from "@/components/ui/spinner"
import { createExpense, recordAttachments, updateExpense } from "@/features/expenses/expenses.actions"
import type { ExpenseDetails, FormOptions } from "@/features/expenses/expenses.queries"
import { ATTACHMENT_LIMITS, CATEGORY_LABELS, EXPENSE_CATEGORIES } from "@/features/expenses/expenses.schema"
import type { ActionResult, Saved } from "@/lib/action-result"
import { uploadExpenseFile, type PreparedFile } from "@/lib/attachments"

const readable = (bytes: number) => (bytes >= 1024 * 1024 ? `${(bytes / (1024 * 1024)).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`)

/**
 * One form for adding and editing a pending expense. Pass `expense` to edit. Status is not a field: it changes only through
 * the workflow buttons. On a new expense you can also choose receipts: they are shrunk here, then uploaded as soon as the
 * expense is saved. On an existing expense the receipts are managed on its details page.
 */
export function ExpenseForm({
  expense, options, defaultDate, defaultRepairOrderId, cancelHref,
}: {
  expense?: ExpenseDetails
  options: FormOptions
  defaultDate: string
  defaultRepairOrderId?: string
  cancelHref: string
}) {
  const [files, setFiles] = useState<PreparedFile[]>([])
  const [stage, setStage] = useState<"saving" | "uploading" | null>(null)

  async function submit(prev: ActionResult<Saved> | null, formData: FormData): Promise<ActionResult<Saved>> {
    if (expense) return updateExpense(prev, formData)

    setStage("saving")
    const result = await createExpense(prev, formData)
    if (!result.ok || files.length === 0) {
      setStage(null)
      return result
    }

    // The expense exists now: send each receipt to its folder, then record the ones that arrived.
    setStage("uploading")
    const { id, next } = result.data
    const sent = []
    for (const { file } of files) {
      try {
        sent.push(await uploadExpenseFile(id, file))
      } catch (error) {
        toast.error(error instanceof Error ? error.message : `${file.name} could not be uploaded.`)
      }
    }
    let message = result.data.message
    if (sent.length) {
      const recorded = await recordAttachments(id, sent)
      if (!recorded.ok) toast.error(recorded.error)
    }
    if (sent.length < files.length) message = "The expense was added, but some files could not be uploaded. Open it to add them again."
    setStage(null)
    return { ok: true, data: { message, next } }
  }

  const [state, action, pending] = useActionState(submit, null)
  useSuccessToast(state, (saved) => saved)
  const errors = state && !state.ok ? state.fieldErrors : undefined
  const typed = state && !state.ok ? state.values : undefined

  const v: Record<string, string> = typed ?? {
    expenseDate: expense?.expenseDate ?? defaultDate,
    category: expense?.category ?? "",
    amount: expense ? String(expense.amount) : "",
    description: expense?.description ?? "",
  }
  const [repairOrderId, setRepairOrderId] = useState(typed?.repairOrderId ?? expense?.repairOrderId ?? defaultRepairOrderId ?? "")
  const remaining = ATTACHMENT_LIMITS.maxFiles - files.length

  return (
    <form action={action} className="max-w-2xl space-y-6" noValidate>
      {expense ? <input type="hidden" name="id" value={expense.id} /> : null}

      <SectionCard title="Expense" icon={Receipt}>
        <FieldGroup>
          <div className="grid gap-5 sm:grid-cols-2">
            <DateField name="expenseDate" label="Date" errors={errors} defaultValue={v.expenseDate} required />
            <Field data-invalid={Boolean(errors?.category)}>
              <FieldLabel htmlFor="category">Category<span className="text-destructive"> *</span></FieldLabel>
              <SelectField
                id="category" name="category" defaultValue={v.category} placeholder="Choose the category" invalid={Boolean(errors?.category)}
                options={EXPENSE_CATEGORIES.map((c) => ({ value: c, label: CATEGORY_LABELS[c] }))}
              />
              <FieldError errors={errors?.category?.map((message) => ({ message }))} />
            </Field>
            <FieldText name="amount" label="Amount (₱)" inputMode="decimal" errors={errors} defaultValue={v.amount} required />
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
            <div className="sm:col-span-2">
              <FieldTextarea name="description" label="Description" errors={errors} defaultValue={v.description} rows={2} />
            </div>
          </div>
        </FieldGroup>
      </SectionCard>

      {!expense ? (
        <SectionCard title="Receipts and files" icon={Paperclip}>
          <div className="space-y-4">
            {files.length ? (
              <ul className="space-y-2">
                {files.map(({ file, originalBytes }, index) => (
                  <li key={`${file.name}-${index}`} className="flex items-center gap-3 rounded-md border p-2">
                    <FileText className="size-5 shrink-0 text-muted-foreground" aria-hidden />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">{file.name}</p>
                      <p className="text-xs text-muted-foreground">
                        {file.size < originalBytes ? `${readable(originalBytes)} shrunk to ${readable(file.size)}` : readable(file.size)}
                      </p>
                    </div>
                    <IconTooltip label="Remove">
                      <Button type="button" variant="ghost" size="icon" aria-label={`Remove ${file.name}`} disabled={pending} onClick={() => setFiles((all) => all.filter((_, i) => i !== index))}>
                        <X />
                      </Button>
                    </IconTooltip>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-muted-foreground">Optional. Add a photo of the receipt now, or later on the expense’s page.</p>
            )}
            <AttachmentPicker onPrepared={(ready) => setFiles((all) => [...all, ...ready])} remaining={remaining} disabled={pending} />
            <p className="text-sm text-muted-foreground">Photos are shrunk before they are sent. Up to 5 files, a PDF at most 5 MB.</p>
          </div>
        </SectionCard>
      ) : null}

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
