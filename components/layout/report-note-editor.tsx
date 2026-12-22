"use client"

import { useState, useTransition } from "react"
import { Pencil } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Spinner } from "@/components/ui/spinner"
import { Textarea } from "@/components/ui/textarea"
import type { ActionResult } from "@/lib/action-result"

/**
 * The note written when a record is completed (a mechanic's service note on a task, the summary note of an expense), read-only or
 * editable in place: Edit opens a box with Save and Cancel. `required` refuses a blank note; otherwise it may be left empty.
 * The module wraps it with its own wording and its own save action. Every version stays in the record's History.
 */
export function ReportNoteEditor({
  id, note, canEdit, required, heading, label, emptyText, save,
}: {
  id: string; note: string | null; canEdit: boolean; required: boolean
  /** A small title above the note, e.g. the mechanic's name. */
  heading?: string
  /** What the note is called, in sentence case: "Service note", "Summary note". */
  label: string
  /** Shown when nothing was written. */
  emptyText: string
  save: (id: string, note: string) => Promise<ActionResult<{ message: string }>>
}) {
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState(note ?? "")
  const [error, setError] = useState<string | null>(null)
  const [pending, startTransition] = useTransition()

  function submit() {
    setError(null)
    if (required && !draft.trim()) { setError(`Write the ${label.toLowerCase()}.`); return }
    startTransition(async () => {
      const result = await save(id, draft)
      if (result.ok) {
        toast.success(result.data.message)
        setEditing(false)
      } else {
        setError(result.error)
      }
    })
  }

  function startEditing() {
    setDraft(note ?? "")
    setError(null)
    setEditing(true)
  }

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        {heading ? <p className="text-sm font-semibold text-primary">{heading}</p> : <span />}
        {canEdit && !editing ? (
          <Button type="button" variant="outline" size="sm" onClick={startEditing} aria-label={`Edit the ${label.toLowerCase()}${heading ? ` of ${heading}` : ""}`}>
            <Pencil /> Edit
          </Button>
        ) : null}
      </div>
      {editing ? (
        <div className="space-y-2">
          <label htmlFor={`note-${id}`} className="sr-only">{label}</label>
          <Textarea id={`note-${id}`} rows={5} value={draft} onChange={(e) => setDraft(e.target.value)} aria-invalid={Boolean(error)} disabled={pending} />
          {error ? <p role="alert" className="text-sm text-destructive">{error}</p> : null}
          <div className="flex flex-wrap gap-2">
            <Button type="button" onClick={submit} disabled={pending}>
              {pending ? <Spinner /> : null}
              {pending ? "Saving…" : "Save changes"}
            </Button>
            <Button type="button" variant="outline" onClick={() => setEditing(false)} disabled={pending}>Cancel</Button>
          </div>
        </div>
      ) : note ? (
        <p className="whitespace-pre-line text-sm">{note}</p>
      ) : (
        <p className="text-sm text-muted-foreground">{emptyText}</p>
      )}
    </div>
  )
}
