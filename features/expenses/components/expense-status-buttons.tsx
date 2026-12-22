"use client"

import { WorkflowButtons, type WorkflowBodies } from "@/components/layout/workflow-buttons"
import { changeExpenseStatus } from "@/features/expenses/expenses.actions"

const BODIES: WorkflowBodies = {
  completed: "From now on the expense counts toward profit. It and its files are locked, so nothing can be edited, added or removed. A Manager can reopen it.",
  cancelled: "The expense stays on file but no longer counts toward profit, and it is locked. A Manager can reopen it.",
  pending: "The expense goes back to pending, so it can be edited again and stops counting toward profit until it is completed.",
}

/** The workflow buttons of an expense: Complete, Cancel (with a reason) and Reopen, for back office. */
export function ExpenseStatusButtons({
  id, status, canComplete, canCancel,
}: { id: string; status: "pending" | "completed" | "cancelled"; canComplete: boolean; canCancel: boolean }) {
  return (
    <WorkflowButtons
      id={id} label="this expense" noun="expense" status={status} canComplete={canComplete} canCancel={canCancel} bodies={BODIES}
      changeStatus={(to, reason) => changeExpenseStatus(id, to, reason)}
    />
  )
}
