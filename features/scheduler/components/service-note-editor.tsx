"use client"

import { ReportNoteEditor } from "@/components/layout/report-note-editor"
import { updateServiceNote } from "@/features/scheduler/scheduler.actions"

/** The service note of a completed task (the mechanic's report). A mechanic's or helper's task cannot have it blank (`required`). */
export function ServiceNoteEditor({
  id, note, canEdit, required, heading,
}: { id: string; note: string | null; canEdit: boolean; required: boolean; /** A small title above the note, e.g. the mechanic's name. */ heading?: string }) {
  return (
    <ReportNoteEditor
      id={id} note={note} canEdit={canEdit} required={required} heading={heading}
      label="Service note" emptyText="No service note was written." save={updateServiceNote}
    />
  )
}
