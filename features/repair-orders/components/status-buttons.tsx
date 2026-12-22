"use client"

import { CheckCircle2 } from "lucide-react"
import { IconTooltip } from "@/components/layout/icon-tooltip"
import { WorkflowButtons, type WorkflowBodies } from "@/components/layout/workflow-buttons"
import { Button } from "@/components/ui/button"
import type { PendingExpenses } from "@/features/expenses/expenses.queries"
import { changeRepairOrderStatus } from "@/features/repair-orders/repair-orders.actions"
import { formatMoney } from "@/lib/format"

const BODIES: WorkflowBodies = {
  completed: "The order is locked: its details and payments can no longer be changed. A Manager can reopen it if something needs fixing.",
  cancelled: "The order stays on file but is locked, no more payments can be added, and its pending scheduled tasks are cancelled too. A Manager can reopen it, but its tasks stay cancelled.",
  pending: "The order goes back to pending, so its details can be edited again.",
}

/**
 * The workflow buttons of a repair order. Complete waits until the order is fully paid and every expense and every scheduled task of it is
 * settled (completed or cancelled); the database checks all three too. Staff cannot see other people's expenses or tasks, so only back
 * office is told how many are pending; for Staff the database answers if one is.
 */
export function StatusButtons({
  id, roNo, status, canComplete, canCancel, balance, pendingExpenses, pendingTasks,
}: {
  id: string; roNo: string; status: "pending" | "completed" | "cancelled"; canComplete: boolean; canCancel: boolean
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

  return (
    <WorkflowButtons
      id={id} label={roNo} noun="order" status={status} canComplete={canComplete} canCancel={canCancel} bodies={BODIES}
      changeStatus={(to, reason) => changeRepairOrderStatus(id, to, reason)}
      completeBlocked={reason ? (
        <IconTooltip label={`First ${reason}`}>
          <span tabIndex={0}>
            <Button type="button" disabled aria-label={`Complete is not available: first ${reason}`}>
              <CheckCircle2 /> Complete
            </Button>
          </span>
        </IconTooltip>
      ) : undefined}
    />
  )
}
