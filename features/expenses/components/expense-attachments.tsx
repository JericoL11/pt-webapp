"use client"

import { useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { FileText, Trash2 } from "lucide-react"
import { toast } from "sonner"
import { AttachmentPicker } from "@/components/layout/attachment-picker"
import { IconTooltip } from "@/components/layout/icon-tooltip"
import {
  AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from "@/components/ui/alert-dialog"
import { Button } from "@/components/ui/button"
import { Spinner } from "@/components/ui/spinner"
import { recordAttachments, removeAttachment } from "@/features/expenses/expenses.actions"
import { ATTACHMENT_LIMITS } from "@/features/expenses/expenses.schema"
import type { AttachmentRow } from "@/features/expenses/expenses.queries"
import { uploadExpenseFile, type PreparedFile } from "@/lib/attachments"

const size = (bytes: number) => (bytes >= 1024 * 1024 ? `${(bytes / (1024 * 1024)).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`)

function RemoveButton({ id, name }: { id: string; name: string }) {
  const router = useRouter()
  const [pending, startTransition] = useTransition()
  const [error, setError] = useState<string | null>(null)

  function confirm() {
    setError(null)
    startTransition(async () => {
      const result = await removeAttachment(id)
      if (result.ok) {
        toast.success(result.data.message)
        router.refresh()
      } else {
        setError(result.error)
      }
    })
  }

  return (
    <AlertDialog onOpenChange={() => setError(null)}>
      <IconTooltip label="Remove">
        <AlertDialogTrigger asChild>
          <Button type="button" variant="ghost" size="icon" className="text-destructive" aria-label={`Remove ${name}`}><Trash2 /></Button>
        </AlertDialogTrigger>
      </IconTooltip>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Remove {name}?</AlertDialogTitle>
          <AlertDialogDescription>The file is deleted from storage. The history keeps a note that it was added and removed.</AlertDialogDescription>
        </AlertDialogHeader>
        {error ? <p role="alert" className="text-sm text-destructive">{error}</p> : null}
        <AlertDialogFooter>
          <AlertDialogCancel type="button">Keep it</AlertDialogCancel>
          <Button type="button" variant="destructive" disabled={pending} onClick={confirm}>
            {pending ? <Spinner /> : null}
            {pending ? "Removing…" : "Remove"}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}

/**
 * The receipts of an expense: thumbnails of the photos and a tile for each PDF, opening in a new tab through a link that works
 * for about an hour. Adding (a pending expense, anyone who can see it) shrinks each photo, uploads it to the private bucket and
 * records it. Removing is for back office, on a pending expense only.
 */
export function ExpenseAttachments({
  expenseId, rows, canAdd, canRemove,
}: { expenseId: string; rows: AttachmentRow[]; canAdd: boolean; canRemove: boolean }) {
  const router = useRouter()
  const [uploading, setUploading] = useState(false)
  const remaining = ATTACHMENT_LIMITS.maxFiles - rows.length

  async function upload(files: PreparedFile[]) {
    setUploading(true)
    const sent = []
    let failed = 0
    for (const { file } of files) {
      try {
        sent.push(await uploadExpenseFile(expenseId, file))
      } catch (error) {
        failed += 1
        toast.error(error instanceof Error ? error.message : `${file.name} could not be uploaded.`)
      }
    }
    if (sent.length) {
      const result = await recordAttachments(expenseId, sent)
      if (result.ok) toast.success(result.data.message)
      else toast.error(result.error)
    }
    setUploading(false)
    if (sent.length || failed) router.refresh()
  }

  return (
    <div className="space-y-4">
      {rows.length === 0 ? (
        <p className="rounded-md border border-dashed p-6 text-center text-sm text-muted-foreground">No receipts or files yet.</p>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {rows.map((file) => (
            <li key={file.id} className="flex items-center gap-3 rounded-md border p-2">
              <a
                href={file.url ?? undefined} target="_blank" rel="noopener noreferrer" aria-label={`Open ${file.fileName}`}
                className="flex size-20 shrink-0 items-center justify-center overflow-hidden rounded-md border bg-muted"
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
                <p className="truncate text-sm font-medium">{file.fileName}</p>
                <p className="text-xs text-muted-foreground">{size(file.sizeBytes)}</p>
              </div>
              {canRemove ? <RemoveButton id={file.id} name={file.fileName} /> : null}
            </li>
          ))}
        </ul>
      )}
      {canAdd ? (
        <div className="space-y-1">
          <AttachmentPicker onPrepared={(files) => void upload(files)} remaining={remaining} disabled={uploading} />
          {uploading ? <p className="flex items-center gap-2 text-sm text-muted-foreground"><Spinner /> Uploading…</p> : null}
          <p className="text-sm text-muted-foreground">Photos are shrunk before they are sent. Up to 5 files, a PDF at most 5 MB.</p>
        </div>
      ) : null}
    </div>
  )
}
