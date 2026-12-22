"use client"

import { useState } from "react"
import { recordAttachments, removeAttachment } from "@/features/expenses/expenses.actions"
import { ATTACHMENT_LIMITS } from "@/features/expenses/expenses.schema"
import type { AttachmentRow } from "@/features/expenses/expenses.queries"
import { uploadExpenseFile, type PreparedFile } from "@/lib/attachments"

/**
 * The file changes of an expense that are waiting for Save: new files (already shrunk, kept in the browser) and saved files marked
 * for removal. Nothing reaches the cloud until `saveExpenseFiles` runs, so a person can still change their mind.
 */
export function useExpenseFiles(existing: AttachmentRow[]) {
  const [files, setFiles] = useState<PreparedFile[]>([])
  const [removeIds, setRemoveIds] = useState<string[]>([])

  const kept = existing.filter((a) => !removeIds.includes(a.id))
  return {
    files,
    removeIds,
    /** How many more files fit: the limit minus what stays and what is queued. */
    remaining: ATTACHMENT_LIMITS.maxFiles - kept.length - files.length,
    dirty: files.length > 0 || removeIds.length > 0,
    addFiles: (ready: PreparedFile[]) => setFiles((all) => [...all, ...ready]),
    dropFile: (index: number) => setFiles((all) => all.filter((_, i) => i !== index)),
    toggleRemove: (id: string) => setRemoveIds((ids) => (ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id])),
    reset: () => { setFiles([]); setRemoveIds([]) },
  }
}

/**
 * Sends the waiting changes: uploads each new file to the expense's folder, records the ones that arrived, then removes the marked
 * ones. Returns a sentence for each thing that went wrong (an empty list means everything worked).
 */
export async function saveExpenseFiles(expenseId: string, files: PreparedFile[], removeIds: string[], onUploading?: () => void): Promise<string[]> {
  const problems: string[] = []
  if (files.length) {
    onUploading?.()
    const sent = []
    for (const { file } of files) {
      try {
        sent.push(await uploadExpenseFile(expenseId, file))
      } catch (error) {
        problems.push(error instanceof Error ? error.message : `${file.name} could not be uploaded.`)
      }
    }
    if (sent.length) {
      const recorded = await recordAttachments(expenseId, sent)
      if (!recorded.ok) problems.push(recorded.error)
    }
  }
  for (const id of removeIds) {
    const removed = await removeAttachment(id)
    if (!removed.ok) problems.push(removed.error)
  }
  return problems
}
