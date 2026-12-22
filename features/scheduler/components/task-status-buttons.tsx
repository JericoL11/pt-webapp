"use client"

import { useState } from "react"
import { WorkflowButtons, WorkflowMenu, type CompleteNote, type WorkflowBodies } from "@/components/layout/workflow-buttons"
import { DeleteTaskDialog } from "@/features/scheduler/components/delete-task-dialog"
import { changeTaskStatus } from "@/features/scheduler/scheduler.actions"

const BODIES: WorkflowBodies = {
  completed: "The task is marked done and locked, so it can no longer be edited. A Manager can reopen it.",
  cancelled: "The task stays on file but is locked and leaves the plan for the day. A Manager can reopen it.",
  pending: "The task goes back to pending, so it can be edited again.",
}

/** What a mechanic's or helper's task asks for when it is completed: a service note, so the Service Admin knows what was done. */
const SERVICE_NOTE: CompleteNote = {
  label: "Service note",
  required: true,
  hint: "What was done, what you found, parts used and anything the Service Admin should know.",
}

type Props = { /** False when the task belongs to a completed or cancelled repair order: it cannot be reopened. */ canReopen?: boolean; id: string; status: "pending" | "completed" | "cancelled"; canComplete: boolean; canCancel: boolean; /** The task is a mechanic's or helper's, so completing it needs a service note. */ needsNote?: boolean }

/** The workflow buttons of a task: Complete (back office, or the person it is assigned to), Cancel (with a reason) and Reopen (back office). */
export function TaskStatusButtons({ id, status, canComplete, canCancel, needsNote, canReopen }: Props) {
  return (
    <WorkflowButtons
      id={id} label="this task" noun="task" status={status} canComplete={canComplete} canCancel={canCancel} canReopen={canReopen} bodies={BODIES}
      completeNote={needsNote ? SERVICE_NOTE : undefined}
      changeStatus={(to, reason) => changeTaskStatus(id, to, reason)}
    />
  )
}

/**
 * The same actions as one dropdown, for a table row (`compact`: an icon-only trigger under a column titled "Action") or a page header.
 * `canDelete` (a pending task, back office) adds Delete, which asks for confirmation and then goes to `deleteNext`.
 */
export function TaskStatusMenu({
  id, status, canComplete, canCancel, needsNote, canReopen, canDelete, deleteNext, compact,
}: Props & { canDelete?: boolean; /** Where to go after a delete; the Scheduler when omitted. */ deleteNext?: string; compact?: boolean }) {
  const [deleting, setDeleting] = useState(false)
  return (
    <>
      <WorkflowMenu
        id={id} label="this task" noun="task" status={status} canComplete={canComplete} canCancel={canCancel} canReopen={canReopen} bodies={BODIES} size={compact ? "sm" : "default"} compact={compact}
        lockedReason={canReopen === false ? "Locked: the repair order is completed or cancelled" : undefined}
        completeNote={needsNote ? SERVICE_NOTE : undefined}
        changeStatus={(to, reason) => changeTaskStatus(id, to, reason)}
        onDelete={canDelete && status === "pending" ? () => setDeleting(true) : undefined}
      />
      {canDelete ? <DeleteTaskDialog id={id} nextHref={deleteNext} open={deleting} onOpenChange={setDeleting} /> : null}
    </>
  )
}
