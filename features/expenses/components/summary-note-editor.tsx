"use client"

import { ReportNoteEditor } from "@/components/layout/report-note-editor"
import { updateExpenseSummary } from "@/features/expenses/expenses.actions"

/** The optional summary note of a completed expense: back office may write, correct or clear it. */
export function SummaryNoteEditor({ id, note, canEdit, heading }: { id: string; note: string | null; canEdit: boolean; heading?: string }) {
  return (
    <ReportNoteEditor
      id={id} note={note} canEdit={canEdit} required={false} heading={heading}
      label="Summary note" emptyText="No summary note was written." save={updateExpenseSummary}
    />
  )
}
