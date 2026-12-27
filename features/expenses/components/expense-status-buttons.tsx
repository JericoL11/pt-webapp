"use client"

import { useState } from "react"
import { WorkflowMenu, type CompleteNote, type WorkflowBodies } from "@/components/layout/workflow-buttons"
import { DeleteExpenseDialog } from "@/features/expenses/components/delete-expense-dialog"
import { changeExpenseStatus } from "@/features/expenses/expenses.actions"

const BODIES: WorkflowBodies = {
  completed: "From now on the expense counts toward profit. It and its files are locked, so nothing can be edited, added or removed. A Manager can reopen it.",
  cancelled: "The expense stays on file but no longer counts toward profit, and it is locked. A Manager can reopen it.",
  pending: "The expense goes back to pending, so it can be edited again and stops counting toward profit until it is completed.",
}

const SUMMARY_NOTE: CompleteNote = {
  label: "Summary note",
  required: false,
  hint: "Optional. What it was for, what was bought, anything the Manager should know.",
}

/**
 * The workflow of an expense as one dropdown (Complete, Cancel, Delete), for back office. `compact` is an icon-only trigger for a table
 * row under a column titled "Action". `canDelete` (a pending expense) adds Delete, which asks for confirmation and then goes to
 * `deleteNext` (the Expenses list when omitted).
 */
export function ExpenseStatusMenu({
  id, status, canComplete, canCancel, canReopen, canDelete, deleteNext, compact, awaitingPayment, completeHint,
}: {
  id: string; status: "pending" | "completed" | "cancelled"; canComplete: boolean; canCancel: boolean
  /** False when the expense belongs to a completed or cancelled repair order: it cannot be reopened. */
  canReopen?: boolean
  canDelete?: boolean; deleteNext?: string; compact?: boolean
  /** True while the expense's repair order still has a balance: it cannot be completed yet. */
  awaitingPayment?: boolean
  /** Said in the Complete window in place of the usual hint (a daily rate shows its hours to be checked). */
  completeHint?: string
}) {
  const [deleting, setDeleting] = useState(false)
  return (
    <>
      <WorkflowMenu
        id={id} label="this expense" noun="expense" status={status} canComplete={canComplete} canCancel={canCancel} canReopen={canReopen} bodies={BODIES}
        lockedReason={canReopen === false ? "Locked: the repair order is completed or cancelled" : undefined}
        completeBlockedReason={awaitingPayment ? "have the repair order fully paid" : undefined}
        size={compact ? "sm" : "default"} compact={compact} completeNote={completeHint ? { ...SUMMARY_NOTE, hint: completeHint } : SUMMARY_NOTE}
        changeStatus={(to, reason) => changeExpenseStatus(id, to, reason)}
        onDelete={canDelete && status === "pending" ? () => setDeleting(true) : undefined}
      />
      {canDelete ? <DeleteExpenseDialog id={id} nextHref={deleteNext} open={deleting} onOpenChange={setDeleting} /> : null}
    </>
  )
}
