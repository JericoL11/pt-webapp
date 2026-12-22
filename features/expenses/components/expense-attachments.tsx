"use client"

import { useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { FileText, Undo2, X } from "lucide-react"
import { toast } from "sonner"
import { AttachmentPicker } from "@/components/layout/attachment-picker"
import { IconTooltip } from "@/components/layout/icon-tooltip"
import { Button } from "@/components/ui/button"
import { Spinner } from "@/components/ui/spinner"
import { saveExpenseFiles, useExpenseFiles } from "@/features/expenses/components/use-expense-files"
import type { AttachmentRow } from "@/features/expenses/expenses.queries"

const size = (bytes: number) => (bytes >= 1024 * 1024 ? `${(bytes / (1024 * 1024)).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`)

/**
 * The receipts of an expense on its details page: thumbnails of the photos and a tile for each PDF, opening in a new tab through a
 * link that works for about an hour. Where the person may add or remove files, changes are only staged: new files wait in the
 * browser and removals are only marked. The Save and Discard bar appears when something is staged, and nothing reaches the cloud
 * until Save.
 */
export function ExpenseAttachments({
  expenseId, rows, canAdd, canRemove,
}: { expenseId: string; rows: AttachmentRow[]; canAdd: boolean; canRemove: boolean }) {
  const router = useRouter()
  const { files, removeIds, remaining, dirty, addFiles, dropFile, toggleRemove, reset } = useExpenseFiles(rows)
  const [pending, startTransition] = useTransition()
  const [stage, setStage] = useState<"uploading" | null>(null)

  function save() {
    startTransition(async () => {
      const problems = await saveExpenseFiles(expenseId, files, removeIds, () => setStage("uploading"))
      setStage(null)
      if (problems.length) problems.forEach((p) => toast.error(p))
      else toast.success("The receipts were saved.")
      reset()
      router.refresh()
    })
  }

  return (
    <div className="space-y-4">
      {rows.length === 0 && files.length === 0 ? (
        <p className="rounded-md border border-dashed p-6 text-center text-sm text-muted-foreground">No receipts or files.</p>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {rows.map((file) => {
            const marked = removeIds.includes(file.id)
            return (
              <li key={file.id} className="flex items-center gap-3 rounded-md border p-2">
                <a
                  href={file.url ?? undefined} target="_blank" rel="noopener noreferrer" aria-label={`Open ${file.fileName}`}
                  className={`flex size-20 shrink-0 items-center justify-center overflow-hidden rounded-md border bg-muted ${marked ? "opacity-40" : ""}`}
                >
                  {file.contentType === "application/pdf" || !file.url ? (
                    <FileText className="size-8 text-muted-foreground" aria-hidden />
                  ) : (
                    // A short-lived signed link, so next/image (which needs a fixed domain) is not used.
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={file.url} alt={file.fileName} loading="lazy" className="size-full object-cover" />
                  )}
                </a>
                <div className="min-w-0 flex-1">
                  <p className={`truncate text-sm font-medium ${marked ? "text-muted-foreground line-through" : ""}`}>{file.fileName}</p>
                  <p className="text-xs text-muted-foreground">{marked ? "Will be removed when you save" : size(file.sizeBytes)}</p>
                </div>
                {canRemove ? (
                  <IconTooltip label={marked ? "Keep it" : "Remove"}>
                    <Button
                      type="button" variant="ghost" size="icon" disabled={pending}
                      aria-label={marked ? `Keep ${file.fileName}` : `Remove ${file.fileName}`}
                      onClick={() => toggleRemove(file.id)}
                    >
                      {marked ? <Undo2 /> : <X />}
                    </Button>
                  </IconTooltip>
                ) : null}
              </li>
            )
          })}
          {files.map(({ file, originalBytes }, index) => (
            <li key={`${file.name}-${index}`} className="flex items-center gap-3 rounded-md border border-dashed p-2">
              <FileText className="size-8 shrink-0 text-muted-foreground" aria-hidden />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">{file.name}</p>
                <p className="text-xs text-muted-foreground">
                  {file.size < originalBytes ? `${size(originalBytes)} shrunk to ${size(file.size)}` : size(file.size)} · will be added when you save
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
      )}

      {canAdd ? <AttachmentPicker onPrepared={addFiles} remaining={remaining} disabled={pending} /> : null}

      {dirty ? (
        <div className="flex flex-col gap-2 rounded-md border bg-muted p-3 sm:flex-row sm:items-center">
          <p className="flex-1 text-sm text-muted-foreground">You have changes to the receipts. Nothing is sent until you save.</p>
          <Button type="button" onClick={save} disabled={pending}>
            {pending ? <Spinner /> : null}
            {pending ? (stage === "uploading" ? "Uploading files…" : "Saving…") : "Save changes"}
          </Button>
          <Button type="button" variant="outline" onClick={reset} disabled={pending}>Discard</Button>
        </div>
      ) : null}
    </div>
  )
}
