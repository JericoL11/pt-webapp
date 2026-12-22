"use client"

import { CheckCircle2 } from "lucide-react"
import { IconTooltip } from "@/components/layout/icon-tooltip"
import { WorkflowButtons, type WorkflowBodies } from "@/components/layout/workflow-buttons"
import { Button } from "@/components/ui/button"
import { changeRepairOrderStatus } from "@/features/repair-orders/repair-orders.actions"
import { formatMoney } from "@/lib/format"

const BODIES: WorkflowBodies = {
  completed: "The order is locked: its details and payments can no longer be changed. A Manager can reopen it if something needs fixing.",
  cancelled: "The order stays on file but is locked and no more payments can be added. A Manager can reopen it.",
  pending: "The order goes back to pending, so its details can be edited again.",
}

/** The workflow buttons of a repair order. Complete waits until the order is fully paid (the database checks it too). */
export function StatusButtons({
  id, roNo, status, canComplete, canCancel, balance,
}: {
  id: string; roNo: string; status: "pending" | "completed" | "cancelled"; canComplete: boolean; canCancel: boolean
  /** What is still unpaid. An order can only be completed once this is zero. */
  balance: number
}) {
  return (
    <WorkflowButtons
      id={id} label={roNo} noun="order" status={status} canComplete={canComplete} canCancel={canCancel} bodies={BODIES}
      changeStatus={(to, reason) => changeRepairOrderStatus(id, to, reason)}
      completeBlocked={balance > 0 ? (
        <IconTooltip label={`Pay the ${formatMoney(balance)} balance first`}>
          <span tabIndex={0}>
            <Button type="button" disabled aria-label={`Complete is not available: ${formatMoney(balance)} is still unpaid`}>
              <CheckCircle2 /> Complete
            </Button>
          </span>
        </IconTooltip>
      ) : undefined}
    />
  )
}
