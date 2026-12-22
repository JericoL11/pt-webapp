"use client"

import { useState, useTransition, type ReactNode } from "react"
import { CheckCircle2, ChevronDown, EllipsisVertical, ListChecks, RotateCcw, Trash2, XCircle } from "lucide-react"
import { toast } from "sonner"
import {
  AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { Button } from "@/components/ui/button"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { IconTooltip } from "@/components/layout/icon-tooltip"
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

/** A note asked for in the Complete window (for example a mechanic's service note). It travels as the `reason` of `changeStatus`. */
export type CompleteNote = { label: string; hint?: string; required: boolean }

type DialogProps = {
  id: string; label: string; noun: string; to: WorkflowTarget; bodies: WorkflowBodies; changeStatus: ChangeStatus
  completeNote?: CompleteNote
  open: boolean; onOpenChange: (open: boolean) => void
}

/** The confirmation window of one workflow change. Cancelling asks for a reason; completing may ask for a note. The page refreshes itself after the change. */
function WorkflowDialog({ id, label, noun, to, bodies, changeStatus, completeNote, open, onOpenChange }: DialogProps) {
  const copy = COPY(noun)[to]
  const [reason, setReason] = useState("")
  const [error, setError] = useState<string | null>(null)
  const [pending, startTransition] = useTransition()
  const note = to === "completed" ? completeNote : undefined
  const asks = to === "cancelled" ? { label: "Reason", hint: undefined, required: true } : note

  function confirm() {
    setError(null)
    if (note?.required && !reason.trim()) { setError(`Write the ${note.label.toLowerCase()}.`); return }
    startTransition(async () => {
      const result = await changeStatus(to, reason)
      if (result.ok) {
        toast.success(result.data.message)
        onOpenChange(false)
        setReason("")
      } else {
        setError(result.error)
      }
    })
  }

  return (
    <AlertDialog open={open} onOpenChange={(next) => { onOpenChange(next); setError(null) }}>
      {/* A window that asks for a note is medium width (the default is small), so there is room to write. */}
      <AlertDialogContent className={note ? "data-[size=default]:sm:max-w-lg" : undefined}>
        <AlertDialogHeader>
          <AlertDialogTitle>{copy.title(label)}</AlertDialogTitle>
          <AlertDialogDescription>{bodies[to]}</AlertDialogDescription>
        </AlertDialogHeader>
        {asks ? (
          <div className="space-y-2">
            <label htmlFor={`reason-${id}-${to}`} className="text-sm font-medium">{asks.label}{asks.required ? <span className="text-destructive"> *</span> : null}</label>
            <Textarea id={`reason-${id}-${to}`} rows={note ? 5 : 3} value={reason} onChange={(e) => setReason(e.target.value)} aria-invalid={Boolean(error)} />
            {asks.hint ? <p className="text-sm text-muted-foreground">{asks.hint}</p> : null}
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

/** One workflow button with its confirmation window. */
function WorkflowAction(props: Omit<DialogProps, "open" | "onOpenChange">) {
  const copy = COPY(props.noun)[props.to]
  const Icon = ICONS[props.to]
  const [open, setOpen] = useState(false)
  return (
    <>
      <Button type="button" variant={props.to === "completed" ? "default" : "outline"} className={props.to === "cancelled" ? "text-destructive" : undefined} onClick={() => setOpen(true)}>
        <Icon /> {copy.button}
      </Button>
      <WorkflowDialog {...props} open={open} onOpenChange={setOpen} />
    </>
  )
}

/**
 * The workflow buttons (Complete, Cancel, Reopen) for a record's current status, limited to what the role may do (the server
 * and the database check again). Used by every module with a Pending, Completed, Cancelled workflow. `completeBlocked`
 * replaces the Complete button when something must happen first (for example a repair order's balance).
 */
export function WorkflowButtons({
  id, label, noun, status, canComplete, canCancel, canReopen = true, bodies, changeStatus, completeBlocked, completeNote,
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
  /** Ask for a note in the Complete window. */
  completeNote?: CompleteNote
}) {
  if (status === "pending") {
    return (
      <>
        {canComplete ? (completeBlocked ?? <WorkflowAction id={id} label={label} noun={noun} to="completed" bodies={bodies} changeStatus={changeStatus} completeNote={completeNote} />) : null}
        {canCancel ? <WorkflowAction id={id} label={label} noun={noun} to="cancelled" bodies={bodies} changeStatus={changeStatus} /> : null}
      </>
    )
  }
  return canCancel && canReopen ? <WorkflowAction id={id} label={label} noun={noun} to="pending" bodies={bodies} changeStatus={changeStatus} /> : null
}

/**
 * The same workflow as `WorkflowButtons`, but as one "Workflow" dropdown button holding Complete and Cancel, for a page that has many
 * actions or a table row. Each item opens the same confirmation window. A finished record shows Reopen as a plain button (or nothing
 * where `canReopen` is false). `onDelete` adds a Delete item (pending records only: the caller passes it only then). `completeBlockedReason` greys Complete out and says why.
 */
export function WorkflowMenu({
  id, label, noun, status, canComplete, canCancel, canReopen = true, bodies, changeStatus, completeBlockedReason, completeNote, size, compact, onDelete, lockedReason,
}: {
  id: string; label: string; noun: string; status: WorkflowTarget
  canComplete: boolean; canCancel: boolean; canReopen?: boolean
  bodies: WorkflowBodies; changeStatus: ChangeStatus
  completeBlockedReason?: string
  completeNote?: CompleteNote
  size?: "sm" | "default"
  /** An icon-only trigger (a table row whose column is already titled "Action"). */
  compact?: boolean
  /** Adds a Delete item (destructive, after a separator) that calls this; the caller shows its own confirmation. */
  onDelete?: () => void
  /** For a compact row of a finished record that cannot be reopened: the greyed-out icon says this. */
  lockedReason?: string
}) {
  const [dialog, setDialog] = useState<WorkflowTarget | null>(null)
  if (status !== "pending") {
    if (!(canCancel && canReopen)) {
      // In a table row the Action icon stays, greyed out, so the row keeps its two icons and says why nothing can be done.
      if (compact && canCancel && lockedReason) {
        return (
          <IconTooltip label={lockedReason}>
            <span tabIndex={0}>
              <Button type="button" variant="ghost" size="icon-sm" disabled aria-label={`Action is not available: ${lockedReason}`}><EllipsisVertical /></Button>
            </span>
          </IconTooltip>
        )
      }
      return null
    }
    if (!compact) return <WorkflowAction id={id} label={label} noun={noun} to="pending" bodies={bodies} changeStatus={changeStatus} />
    // In a table row the Action icon stays the same for every status: a finished record's menu holds Reopen.
    return (
      <>
        <DropdownMenu>
          <IconTooltip label="Action">
            <DropdownMenuTrigger asChild>
              <Button type="button" variant="ghost" size="icon-sm" aria-label={`Action for ${label}`}><EllipsisVertical /></Button>
            </DropdownMenuTrigger>
          </IconTooltip>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onSelect={() => setDialog("pending")} className="min-h-10"><RotateCcw /> Reopen</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
        <WorkflowDialog id={id} label={label} noun={noun} bodies={bodies} changeStatus={changeStatus} to="pending" open={dialog === "pending"} onOpenChange={(o) => setDialog(o ? "pending" : null)} />
      </>
    )
  }
  if (!canComplete && !canCancel && !onDelete) return null
  const common = { id, label, noun, bodies, changeStatus, completeNote }
  return (
    <>
      <DropdownMenu>
        {compact ? (
          <IconTooltip label="Action">
            <DropdownMenuTrigger asChild>
              <Button type="button" variant="ghost" size="icon-sm" aria-label={`Action for ${label}`}><EllipsisVertical /></Button>
            </DropdownMenuTrigger>
          </IconTooltip>
        ) : (
          <DropdownMenuTrigger asChild>
            <Button type="button" variant="outline" size={size} aria-label={`Workflow for ${label}`}>
              <ListChecks /> Workflow <ChevronDown />
            </Button>
          </DropdownMenuTrigger>
        )}
        <DropdownMenuContent align="end">
          {canComplete ? (
            <DropdownMenuItem disabled={Boolean(completeBlockedReason)} onSelect={() => setDialog("completed")} className="min-h-10">
              <CheckCircle2 /> Complete
              {completeBlockedReason ? <span className="sr-only"> is not available: first {completeBlockedReason}</span> : null}
            </DropdownMenuItem>
          ) : null}
          {completeBlockedReason && canComplete ? (
            <p className="max-w-64 px-2 pb-2 text-xs text-muted-foreground">First {completeBlockedReason}.</p>
          ) : null}
          {canCancel ? (
            <DropdownMenuItem variant="destructive" onSelect={() => setDialog("cancelled")} className="min-h-10">
              <XCircle /> Cancel {noun}
            </DropdownMenuItem>
          ) : null}
          {onDelete ? (
            <>
              {canComplete || canCancel ? <DropdownMenuSeparator /> : null}
              <DropdownMenuItem variant="destructive" onSelect={onDelete} className="min-h-10">
                <Trash2 /> Delete
              </DropdownMenuItem>
            </>
          ) : null}
        </DropdownMenuContent>
      </DropdownMenu>
      <WorkflowDialog {...common} to="completed" open={dialog === "completed"} onOpenChange={(o) => setDialog(o ? "completed" : null)} />
      <WorkflowDialog {...common} to="cancelled" open={dialog === "cancelled"} onOpenChange={(o) => setDialog(o ? "cancelled" : null)} />
    </>
  )
}
