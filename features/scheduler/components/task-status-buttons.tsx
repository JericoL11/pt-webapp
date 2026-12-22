"use client"

import { WorkflowButtons, WorkflowMenu, type CompleteNote, type WorkflowBodies } from "@/components/layout/workflow-buttons"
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

type Props = { id: string; status: "pending" | "completed" | "cancelled"; canComplete: boolean; canCancel: boolean; /** The task is a mechanic's or helper's, so completing it needs a service note. */ needsNote?: boolean }

/** The workflow buttons of a task: Complete (back office, or the person it is assigned to), Cancel (with a reason) and Reopen (back office). */
export function TaskStatusButtons({ id, status, canComplete, canCancel, needsNote }: Props) {
  return (
    <WorkflowButtons
      id={id} label="this task" noun="task" status={status} canComplete={canComplete} canCancel={canCancel} bodies={BODIES}
      completeNote={needsNote ? SERVICE_NOTE : undefined}
      changeStatus={(to, reason) => changeTaskStatus(id, to, reason)}
    />
  )
}

/** The same actions as one "Workflow" dropdown, for a row in a table (the scheduled tasks of a repair order). */
export function TaskStatusMenu({ id, status, canComplete, canCancel, needsNote }: Props) {
  return (
    <WorkflowMenu
      id={id} label="this task" noun="task" status={status} canComplete={canComplete} canCancel={canCancel} bodies={BODIES} size="sm"
      completeNote={needsNote ? SERVICE_NOTE : undefined}
      changeStatus={(to, reason) => changeTaskStatus(id, to, reason)}
    />
  )
}
