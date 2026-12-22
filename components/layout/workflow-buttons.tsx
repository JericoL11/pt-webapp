"use client"

import { useState, useTransition, type ReactNode } from "react"
import { CheckCircle2, RotateCcw, XCircle } from "lucide-react"
import { toast } from "sonner"
import {
  AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from "@/components/ui/alert-dialog"
import { Button } from "@/components/ui/button"
import { Spinner } from "@/components/ui/spinner"
import { Textarea } from "@/components/ui/textarea"
import type { ActionResult, Saved } from "@/lib/action-result"

export type WorkflowTarget = "completed" | "cancelled" | "pending"

/** What each confirmation window says: the consequence in plain words, for this kind of record. */
export type WorkflowBodies = Record<WorkflowTarget, string>

const COPY = (noun: string): Record<WorkflowTarget, { button: string; title: (label: string) => string; confirm: string; busy: string }> => ({
  completed: { button: "Complete", title: (label) => `Complete ${label}?`, confirm: "Complete", busy: "Completing…" },
  cancelled: { button: `Cancel ${noun}`, title: (label) => `Cancel ${label}?`, confirm: `Cancel ${noun}`, busy: "Cancelling…" },
  pending: { button: "Reopen", title: (label) => `Reopen ${label}?`, confirm: "Reopen", busy: "Reopening…" },
})

const ICONS = { completed: CheckCircle2, cancelled: XCircle, pending: RotateCcw }

type ChangeStatus = (to: WorkflowTarget, reason: string) => Promise<ActionResult<Saved>>

/** One workflow button with its confirmation. Cancelling asks for a reason. The page refreshes itself after the change. */
function WorkflowAction({
  id, label, noun, to, bodies, changeStatus,
}: { id: string; label: string; noun: string; to: WorkflowTarget; bodies: WorkflowBodies; changeStatus: ChangeStatus }) {
  const copy = COPY(noun)[to]
  const Icon = ICONS[to]
  const [open, setOpen] = useState(false)
  const [reason, setReason] = useState("")
  const [error, setError] = useState<string | null>(null)
  const [pending, startTransition] = useTransition()

  function confirm() {
    setError(null)
    startTransition(async () => {
      const result = await changeStatus(to, reason)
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
          <AlertDialogTitle>{copy.title(label)}</AlertDialogTitle>
          <AlertDialogDescription>{bodies[to]}</AlertDialogDescription>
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

/**
 * The workflow buttons (Complete, Cancel, Reopen) for a record's current status, limited to what the role may do (the server
 * and the database check again). Used by every module with a Pending, Completed, Cancelled workflow. `completeBlocked`
 * replaces the Complete button when something must happen first (for example a repair order's balance).
 */
export function WorkflowButtons({
  id, label, noun, status, canComplete, canCancel, canReopen = true, bodies, changeStatus, completeBlocked,
}: {
  id: string
  /** How the record is named in the confirmation, e.g. "RO-0001" or "this expense". */
  label: string
  /** The kind of record, for the Cancel button: "order" gives "Cancel order". */
  noun: string
  status: WorkflowTarget
  canComplete: boolean
  canCancel: boolean
  /** False where a finished record is final (a repair order): no Reopen button. */
  canReopen?: boolean
  bodies: WorkflowBodies
  changeStatus: ChangeStatus
  completeBlocked?: ReactNode
}) {
  if (status === "pending") {
    return (
      <>
        {canComplete ? (completeBlocked ?? <WorkflowAction id={id} label={label} noun={noun} to="completed" bodies={bodies} changeStatus={changeStatus} />) : null}
        {canCancel ? <WorkflowAction id={id} label={label} noun={noun} to="cancelled" bodies={bodies} changeStatus={changeStatus} /> : null}
      </>
    )
  }
  return canCancel && canReopen ? <WorkflowAction id={id} label={label} noun={noun} to="pending" bodies={bodies} changeStatus={changeStatus} /> : null
}
