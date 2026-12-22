"use client"

import { useEffect, useState } from "react"
import { Wrench } from "lucide-react"
import { SectionCard } from "@/components/layout/section-card"
import { Checkbox } from "@/components/ui/checkbox"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Skeleton } from "@/components/ui/skeleton"
import { loadAvailability } from "@/features/scheduler/scheduler.actions"
import type { Availability } from "@/features/scheduler/scheduler.queries"
import { formatDate } from "@/lib/format"

type Answer = { date: string; availability: Availability | null }

/**
 * Next to the date of a repair order: the mechanics and helpers with no task on that day (open for scheduling), then those who
 * already have tasks. It asks again whenever the date changes. Back office only (Staff cannot see other people's tasks).
 * When `selectable` (the Add repair order form), each available person has a checkbox: the chosen ones are scheduled on this date
 * when the order is saved. On the edit page it only shows who is free (use Add task on the order to schedule someone).
 */
export function AvailableMechanics({
  date, selectable = false, selected = [], onToggle, onLoaded,
}: {
  date: string
  selectable?: boolean
  selected?: string[]
  onToggle?: (id: string, checked: boolean) => void
  /** Called with the ids that are free on the date once they are known, so the form can drop choices that no longer apply. */
  onLoaded?: (availableIds: string[]) => void
}) {
  const [answer, setAnswer] = useState<Answer | null>(null)
  const [query, setQuery] = useState("")
  useEffect(() => {
    let stale = false
    void loadAvailability(date).then((r) => {
      if (stale) return
      setAnswer({ date, availability: r.ok ? r.availability : null })
      if (r.ok) onLoaded?.(r.availability.available.map((p) => p.id))
    })
    return () => { stale = true }
    // `onLoaded` is the parent's setter wrapper and changes every render; the panel asks again only when the date changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [date])

  const loading = answer?.date !== date
  const a = answer?.date === date ? answer.availability : null
  // The search matches the name, the number (MEC-0012) and the position, in both lists. A ticked person stays ticked when hidden.
  const needle = query.trim().toLowerCase()
  const matches = (p: { name: string; employeeNo: string; position: string }) =>
    !needle || [p.name, p.employeeNo, p.position].some((v) => v.toLowerCase().includes(needle))
  const available = a?.available.filter(matches) ?? []
  const busy = a?.busy.filter(matches) ?? []

  return (
    <SectionCard title="Available mechanics" icon={Wrench}>
      {!date ? (
        <p className="text-sm text-muted-foreground">Choose the date to see who is free.</p>
      ) : loading ? (
        <div className="space-y-2" role="status" aria-label="Loading who is available">
          <Skeleton className="h-5 w-3/4" /><Skeleton className="h-5 w-2/3" /><Skeleton className="h-5 w-4/5" />
        </div>
      ) : !a ? (
        <p className="text-sm text-muted-foreground">Could not load who is available. Try another date.</p>
      ) : (
        <div className="space-y-4">
          <p className="text-sm text-muted-foreground">
            Open for scheduling on {formatDate(date)}.{selectable ? " Tick the ones to schedule on this order." : ""}
          </p>
          <Input
            type="search" value={query} onChange={(e) => setQuery(e.target.value)}
            placeholder="Search by name or number" aria-label="Search mechanics" autoComplete="off"
          />
          {a.available.length === 0 ? (
            <p className="rounded-md border border-dashed p-4 text-center text-sm text-muted-foreground">Everyone already has a task on this day.</p>
          ) : available.length === 0 ? (
            <p className="rounded-md border border-dashed p-4 text-center text-sm text-muted-foreground">No available mechanic matches.</p>
          ) : (
            <ul className="max-h-[min(18rem,40vh)] overflow-y-auto pr-1" aria-label="Available">
              {available.map((p) => (
                <li key={p.id}>
                  <Label htmlFor={`avail-${p.id}`} className="flex min-h-10 cursor-pointer items-center gap-3 text-sm font-normal">
                    {selectable ? (
                      <Checkbox id={`avail-${p.id}`} checked={selected.includes(p.id)} onCheckedChange={(c) => onToggle?.(p.id, c === true)} />
                    ) : null}
                    <span className="flex-1 font-medium">{p.name}</span>
                    <span className="shrink-0 text-xs text-muted-foreground"><span className="font-mono">{p.employeeNo}</span> · {p.position}</span>
                  </Label>
                </li>
              ))}
            </ul>
          )}
          {busy.length > 0 ? (
            <div className="space-y-1 border-t pt-3">
              <p className="text-sm font-semibold text-primary">Already has tasks ({busy.length})</p>
              <ul className="max-h-[min(10rem,20vh)] space-y-1 overflow-y-auto pr-1 text-sm text-muted-foreground" aria-label="Busy">
                {busy.map((p) => (
                  <li key={p.id} className="flex items-baseline justify-between gap-3">
                    <span>{p.name}</span>
                    <span className="shrink-0 text-xs">{p.tasks} {p.tasks === 1 ? "task" : "tasks"}</span>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
          <p className="text-xs text-muted-foreground">
            {selectable
              ? "Each ticked person gets an all-day task on this order when you save. Times can be set later on the task."
              : "To schedule someone, open the order and use Add task."}
          </p>
        </div>
      )}
    </SectionCard>
  )
}
