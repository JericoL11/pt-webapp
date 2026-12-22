"use client"

import { useState } from "react"
import { ClipboardCheck } from "lucide-react"
import { IconTooltip } from "@/components/layout/icon-tooltip"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { ServiceNoteEditor } from "@/features/scheduler/components/service-note-editor"

/**
 * The "summary report" icon of one task (a row's Action column): on a completed task it opens a window with the mechanic's service note,
 * editable in place; on any other task it is greyed out and says why. Pairs with the Workflow icon next to it.
 */
export function TaskReportButton({
  id, status, title, date, employeeName, note, required, canEdit,
}: {
  id: string; status: "pending" | "completed" | "cancelled"; title: string; /** Already formatted, e.g. "Dec 22, 2026". */ date: string
  employeeName: string; note: string | null; /** A mechanic's or helper's task: the note cannot be blank. */ required: boolean; canEdit: boolean
}) {
  const [open, setOpen] = useState(false)
  if (status !== "completed") {
    const why = status === "cancelled" ? "Cancelled: no report" : "No report until the task is completed"
    return (
      <IconTooltip label={why}>
        <span tabIndex={0}>
          <Button type="button" variant="ghost" size="icon-sm" disabled aria-label={`Summary report is not available: ${why.toLowerCase()}`}><ClipboardCheck /></Button>
        </span>
      </IconTooltip>
    )
  }
  return (
    <>
      <IconTooltip label="Summary report">
        <Button type="button" variant="ghost" size="icon-sm" onClick={() => setOpen(true)} aria-label={`Summary report of ${title}`}><ClipboardCheck /></Button>
      </IconTooltip>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[90svh] overflow-y-auto sm:max-w-2xl [&>[data-slot=dialog-close]]:text-sidebar-foreground [&>[data-slot=dialog-close]]:hover:bg-sidebar-accent [&>[data-slot=dialog-close]]:hover:text-sidebar-foreground">
          <DialogHeader className="-mx-4 -mt-4 rounded-t-xl border-b-2 border-sidebar-primary bg-sidebar p-4 pr-12 text-sidebar-foreground">
            <DialogTitle className="text-base font-semibold text-sidebar-accent-foreground">Summary report</DialogTitle>
            <DialogDescription className="text-sidebar-foreground/70">{title} · {date}</DialogDescription>
          </DialogHeader>
          <ServiceNoteEditor id={id} note={note} required={required} canEdit={canEdit} heading={`Service note · ${employeeName}`} />
        </DialogContent>
      </Dialog>
    </>
  )
}
