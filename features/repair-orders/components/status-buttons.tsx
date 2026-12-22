"use client"

import { useState } from "react"
import { WorkflowMenu, type WorkflowBodies } from "@/components/layout/workflow-buttons"
import { DeleteRepairOrderDialog } from "@/features/repair-orders/components/delete-repair-order-dialog"
import type { PendingExpenses } from "@/features/expenses/expenses.queries"
import { changeRepairOrderStatus } from "@/features/repair-orders/repair-orders.actions"
import { formatMoney } from "@/lib/format"

const BODIES: WorkflowBodies = {
  completed: "The order is locked for good: its details and payments can no longer be changed, and it cannot be reopened.",
  cancelled: "The order stays on file but is locked for good: no more payments can be added, its pending scheduled tasks are cancelled too, and it cannot be reopened.",
  pending: "A completed or cancelled order cannot be reopened.",
}

/**
 * The workflow of a repair order, as one "Workflow" dropdown (Complete, Cancel). Complete waits until the order is fully paid and every expense and every scheduled task of it is
 * settled (completed or cancelled); the database checks all three too. Staff cannot see other people's expenses or tasks, so only back
 * office is told how many are pending; for Staff the database answers if one is.
 */
export function StatusButtons({
  id, roNo, status, canComplete, canCancel, canDelete, balance, pendingExpenses, pendingTasks,
}: {
  id: string; roNo: string; status: "pending" | "completed" | "cancelled"; canComplete: boolean; canCancel: boolean
  /** Adds Delete to the dropdown (a pending order, for roles that may delete). */
  canDelete?: boolean
  /** What is still unpaid. An order can only be completed once this is zero. */
  balance: number
  /** Back office only: the expenses of this order that are not completed or cancelled yet. */
  pendingExpenses?: PendingExpenses
  /** Back office only: how many scheduled tasks of this order are not completed or cancelled yet. */
  pendingTasks?: number
}) {
  const waiting: string[] = []
  if (balance > 0) waiting.push(`pay the ${formatMoney(balance)} balance`)
  if (pendingExpenses && pendingExpenses.count > 0) waiting.push(`complete or cancel the ${pendingExpenses.count} pending ${pendingExpenses.count === 1 ? "expense" : "expenses"}`)
  if (pendingTasks && pendingTasks > 0) waiting.push(`complete or cancel the ${pendingTasks} pending ${pendingTasks === 1 ? "task" : "tasks"}`)
  const reason = waiting.join(" and ")
  const [deleting, setDeleting] = useState(false)

  return (
    <>
    <WorkflowMenu
      id={id} label={roNo} noun="order" status={status} canComplete={canComplete} canCancel={canCancel} canReopen={false} bodies={BODIES}
      changeStatus={(to, reason) => changeRepairOrderStatus(id, to, reason)}
      completeBlockedReason={reason || undefined}
      onDelete={canDelete && status === "pending" ? () => setDeleting(true) : undefined}
    />
    {canDelete ? <DeleteRepairOrderDialog id={id} roNo={roNo} open={deleting} onOpenChange={setDeleting} /> : null}
    </>
  )
}
