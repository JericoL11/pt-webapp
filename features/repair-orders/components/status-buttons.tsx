"use client"

import { useState, useTransition } from "react"
import { CheckCircle2, RotateCcw, XCircle } from "lucide-react"
import { toast } from "sonner"
import {
  AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from "@/components/ui/alert-dialog"
import { Button } from "@/components/ui/button"
import { Spinner } from "@/components/ui/spinner"
import { Textarea } from "@/components/ui/textarea"
import { IconTooltip } from "@/components/layout/icon-tooltip"
import { formatMoney } from "@/lib/format"
import { changeRepairOrderStatus } from "@/features/repair-orders/repair-orders.actions"

type Target = "completed" | "cancelled" | "pending"

const COPY: Record<Target, { button: string; title: (no: string) => string; body: string; confirm: string; busy: string }> = {
  completed: {
    button: "Complete",
    title: (no) => `Complete ${no}?`,
    body: "The order is locked: its details and payments can no longer be changed. A Manager can reopen it if something needs fixing.",
    confirm: "Complete", busy: "Completing…",
  },
  cancelled: {
    button: "Cancel order",
    title: (no) => `Cancel ${no}?`,
    body: "The order stays on file but is locked and no more payments can be added. A Manager can reopen it.",
    confirm: "Cancel order", busy: "Cancelling…",
  },
  pending: {
    button: "Reopen",
    title: (no) => `Reopen ${no}?`,
    body: "The order goes back to pending, so its details can be edited again.",
    confirm: "Reopen", busy: "Reopening…",
  },
}

const ICONS = { completed: CheckCircle2, cancelled: XCircle, pending: RotateCcw }

/** One workflow button with its confirmation. Cancelling asks for a reason. The page refreshes itself after the change. */
function StatusAction({ id, roNo, to }: { id: string; roNo: string; to: Target }) {
  const copy = COPY[to]
  const Icon = ICONS[to]
  const [open, setOpen] = useState(false)
  const [reason, setReason] = useState("")
  const [error, setError] = useState<string | null>(null)
  const [pending, startTransition] = useTransition()

  function confirm() {
    setError(null)
    startTransition(async () => {
      const result = await changeRepairOrderStatus(id, to, reason)
      if (result.ok) {
        toast.success(result.data.message)
        setOpen(false)
        setReason("")
      } else {
        setError(result.error)
      }
    })
  }

  return (
    <AlertDialog open={open} onOpenChange={(next) => { setOpen(next); setError(null) }}>
      <AlertDialogTrigger asChild>
        <Button type="button" variant={to === "completed" ? "default" : "outline"} className={to === "cancelled" ? "text-destructive" : undefined}>
          <Icon /> {copy.button}
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{copy.title(roNo)}</AlertDialogTitle>
          <AlertDialogDescription>{copy.body}</AlertDialogDescription>
        </AlertDialogHeader>
        {to === "cancelled" ? (
          <div className="space-y-2">
            <label htmlFor={`reason-${id}`} className="text-sm font-medium">Reason<span className="text-destructive"> *</span></label>
            <Textarea id={`reason-${id}`} rows={3} value={reason} onChange={(e) => setReason(e.target.value)} aria-invalid={Boolean(error)} />
          </div>
        ) : null}
        {error ? <p role="alert" className="text-sm text-destructive">{error}</p> : null}
        <AlertDialogFooter>
          <AlertDialogCancel type="button">Keep it</AlertDialogCancel>
          <Button type="button" variant={to === "cancelled" ? "destructive" : "default"} disabled={pending} onClick={confirm}>
            {pending ? <Spinner /> : null}
            {pending ? copy.busy : copy.confirm}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}

/** The workflow buttons for the order's current status, limited to what the role may do (the server and database check again). */
export function StatusButtons({
  id, roNo, status, canComplete, canCancel, balance,
}: {
  id: string; roNo: string; status: "pending" | "completed" | "cancelled"; canComplete: boolean; canCancel: boolean
  /** What is still unpaid. An order can only be completed once this is zero. */
  balance: number
}) {
  if (status === "pending") {
    return (
      <>
        {canComplete ? (
          balance > 0 ? (
            <IconTooltip label={`Pay the ${formatMoney(balance)} balance first`}>
              <span tabIndex={0}>
                <Button type="button" disabled aria-label={`Complete is not available: ${formatMoney(balance)} is still unpaid`}>
                  <CheckCircle2 /> Complete
                </Button>
              </span>
            </IconTooltip>
          ) : <StatusAction id={id} roNo={roNo} to="completed" />
        ) : null}
        {canCancel ? <StatusAction id={id} roNo={roNo} to="cancelled" /> : null}
      </>
    )
  }
  return canCancel ? <StatusAction id={id} roNo={roNo} to="pending" /> : null
}
