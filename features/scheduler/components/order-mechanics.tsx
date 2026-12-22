"use client"

import { useEffect, useState } from "react"
import { Wrench } from "lucide-react"
import { Skeleton } from "@/components/ui/skeleton"
import { loadOrderMechanics } from "@/features/scheduler/scheduler.actions"
import type { OrderMechanic } from "@/features/scheduler/scheduler.queries"

type Answer = { id: string; people: OrderMechanic[] | null }

/**
 * Who works on a repair order: the mechanics and helpers who have a task on it, with their number, position and task count.
 * Shown under the repair order choice on the expense form, so the person sees whose job the cost belongs to. It asks again
 * whenever the order changes. Back office only: for anyone else (or an order with nobody) it shows nothing it should not.
 */
export function OrderMechanics({ repairOrderId }: { repairOrderId: string }) {
  const [answer, setAnswer] = useState<Answer | null>(null)
  useEffect(() => {
    if (!repairOrderId) return
    let stale = false
    void loadOrderMechanics(repairOrderId).then((r) => {
      if (!stale) setAnswer({ id: repairOrderId, people: r.ok ? r.people : null })
    })
    return () => { stale = true }
  }, [repairOrderId])

  if (!repairOrderId) return null
  const loading = answer?.id !== repairOrderId
  // `null` means this person may not see it (Staff): show nothing rather than an empty box.
  if (!loading && answer.people === null) return null

  return (
    <div className="rounded-md border bg-muted/40 p-3 text-sm" aria-live="polite">
      <p className="flex items-center gap-2 font-semibold text-primary"><Wrench className="size-4" aria-hidden /> Mechanics on this order</p>
      {loading ? (
        <div className="mt-2 space-y-2" role="status" aria-label="Loading the mechanics of this order">
          <Skeleton className="h-4 w-2/3" /><Skeleton className="h-4 w-1/2" />
        </div>
      ) : answer.people!.length === 0 ? (
        <p className="mt-1 text-muted-foreground">No mechanic is scheduled on this order yet.</p>
      ) : (
        <ul className="mt-2 space-y-1">
          {answer.people!.map((p) => (
            <li key={p.id} className="flex flex-wrap items-baseline gap-x-2">
              <span className="font-medium">{p.name}</span>
              <span className="font-mono text-xs text-muted-foreground">{p.employeeNo}</span>
              <span className="text-muted-foreground">· {p.position} · {p.tasks} {p.tasks === 1 ? "task" : "tasks"}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
