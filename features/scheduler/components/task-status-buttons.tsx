"use client"

import { WorkflowButtons, type WorkflowBodies } from "@/components/layout/workflow-buttons"
import { changeTaskStatus } from "@/features/scheduler/scheduler.actions"

const BODIES: WorkflowBodies = {
  completed: "The task is marked done and locked, so it can no longer be edited. A Manager can reopen it.",
  cancelled: "The task stays on file but is locked and leaves the plan for the day. A Manager can reopen it.",
  pending: "The task goes back to pending, so it can be edited again.",
}

/** The workflow buttons of a task: Complete (back office, or the person it is assigned to), Cancel (with a reason) and Reopen (back office). */
export function TaskStatusButtons({
  id, status, canComplete, canCancel,
}: { id: string; status: "pending" | "completed" | "cancelled"; canComplete: boolean; canCancel: boolean }) {
  return (
    <WorkflowButtons
      id={id} label="this task" noun="task" status={status} canComplete={canComplete} canCancel={canCancel} bodies={BODIES}
      changeStatus={(to, reason) => changeTaskStatus(id, to, reason)}
    />
  )
}
