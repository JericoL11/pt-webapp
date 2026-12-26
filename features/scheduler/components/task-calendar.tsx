"use client"

import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { LoadingPill } from "@/components/layout/loading-pill"
import { StatusBadge } from "@/components/layout/status-badge"
import { Button } from "@/components/ui/button"
import Link from "next/link"
import { formatDate } from "@/lib/format"
import { useRouter } from "next/navigation"
import { useCallback, useEffect, useMemo, useRef, useState, useTransition } from "react"
import dayjs from "dayjs"
import { CalendarClock, Wrench } from "lucide-react"
import { IlamyCalendar, type CalendarEvent, type CellInfo, type EventFormProps, type IlamyCalendarApi } from "@ilamy/calendar"
import { toast } from "sonner"
import { SelectField } from "@/components/layout/select-field"
import { loadCalendarTasks, rescheduleTask } from "@/features/scheduler/scheduler.actions"
import type { PositionFilter, TaskRow } from "@/features/scheduler/scheduler.queries"
import { hhmm, timeRange } from "@/features/scheduler/week"
import { listHref } from "@/lib/search-params"

type Person = { id: string; employeeNo: string; name: string }
type Range = { from: string; to: string }

/** The same colors as `StatusBadge` (design tokens, never a hex here), so a task reads the same on the calendar and in a list. */
// The look of a task by status: the design system's own status tokens, never a hex, the same colors as `StatusBadge`. Because the
// calendar draws events through `renderEvent` below, the library paints no background of its own, so the renderer applies this style.
// The same colors go to the library as Tailwind classes (it reads them as class names) for the ghost shown while a task is dragged.
const STATUS_STYLE: Record<TaskRow["status"], { backgroundColor: string; color: string }> = {
  pending: { backgroundColor: "var(--status-pending)", color: "var(--status-pending-foreground)" },
  completed: { backgroundColor: "var(--status-completed)", color: "var(--status-completed-foreground)" },
  cancelled: { backgroundColor: "var(--status-cancelled)", color: "var(--status-cancelled-foreground)" },
}
/** Which tasks matter most on the calendar: open and finished work first, cancelled last. */
const STATUS_RANK: Record<TaskRow["status"], number> = { pending: 0, completed: 1, cancelled: 2 }
const STATUS_COLORS: Record<TaskRow["status"], { backgroundColor: string; color: string }> = {
  pending: { backgroundColor: "bg-[var(--status-pending)]", color: "text-[var(--status-pending-foreground)]" },
  completed: { backgroundColor: "bg-[var(--status-completed)]", color: "text-[var(--status-completed-foreground)]" },
  cancelled: { backgroundColor: "bg-[var(--status-cancelled)]", color: "text-[var(--status-cancelled-foreground)]" },
}

/** What a task is for, from whether it belongs to a repair order. Each kind has its own icon and color, the same in every view. */
type Kind = "repair_order" | "other"
const KINDS: Record<Kind, { label: string; icon: typeof Wrench; color: string }> = {
  repair_order: { label: "Repair order", icon: Wrench, color: "var(--chart-2)" },
  other: { label: "Simple schedule or appointment", icon: CalendarClock, color: "var(--chart-4)" },
}

/** The icon chip in front of a task's title: white, so it reads on the pending, completed and cancelled colors alike. */
function KindIcon({ kind, className }: { kind: Kind; className?: string }) {
  const { label, icon: Icon, color } = KINDS[kind]
  return (
    <span
      data-kind={kind} title={label}
      className={`inline-flex size-4 shrink-0 items-center justify-center rounded-full bg-white ${className ?? ""}`}
      style={{ color }}
    >
      <Icon className="size-3" aria-hidden />
      <span className="sr-only">{label}: </span>
    </span>
  )
}

/** What pointing at a task shows: the chip only has room for the first name and the title. */
function tooltip(t: TaskRow) {
  return [timeRange(t.startTime, t.endTime), t.employeeName, t.title, t.customerName ? `Customer: ${t.customerName}` : null].filter(Boolean).join("\n")
}

/** A task as a calendar event. A task with no time is an all-day event. Dates are the shop's wall-clock time, never converted. */
function toEvent(t: TaskRow, who: string): CalendarEvent {
  const timed = Boolean(t.startTime)
  const start = dayjs(`${t.taskDate}T${timed ? hhmm(t.startTime!) : "00:00"}`)
  const end = timed ? dayjs(`${t.taskDate}T${hhmm(t.endTime ?? t.startTime!)}`).add(t.endTime ? 0 : 1, "hour") : start
  return {
    id: t.id, title: `${who}: ${t.title}`, start, end, allDay: !timed,
    data: { kind: (t.repairOrderId ? "repair_order" : "other") satisfies Kind, status: t.status, who, what: t.title, tip: tooltip(t) },
    ...STATUS_COLORS[t.status],
    // Only a pending task can be moved: the database refuses anything else.
    editable: t.status === "pending",
  }
}

/**
 * The Year view draws each event as a bare 3px dot, with no way to style it per event. This colors each dot of a day by the kind of
 * task (repair order yellow, appointment green, repair orders first) and names them in the day's title, so the kinds can be told
 * apart in every view. It only sets styles on the library's dots, so if the library changes its markup the dots stay as they were.
 */
function useYearDots(box: React.RefObject<HTMLDivElement | null>, tasks: TaskRow[]) {
  useEffect(() => {
    const el = box.current
    if (!el) return
    const byDay = new Map<string, Kind[]>()
    for (const t of tasks) byDay.set(t.taskDate, [...(byDay.get(t.taskDate) ?? []), t.repairOrderId ? "repair_order" : "other"])
    for (const kinds of byDay.values()) kinds.sort((a, b) => (a === b ? 0 : a === "repair_order" ? -1 : 1))

    let frame = 0
    const paint = () => {
      for (const cell of el.querySelectorAll<HTMLElement>('[data-testid^="year-day-"]')) {
        const kinds = byDay.get(cell.dataset.testid!.slice(-10))
        if (!kinds) continue
        const dots = cell.querySelectorAll<HTMLElement>(":scope > div > span")
        dots.forEach((dot, i) => {
          const kind = kinds[i]
          if (!kind) return
          // A white ring keeps a navy dot visible on today's navy circle.
          Object.assign(dot.style, { backgroundColor: KINDS[kind].color, width: "5px", height: "5px", boxShadow: "0 0 0 1px #fff" })
        })
        const repairOrders = kinds.filter((k) => k === "repair_order").length
        const others = kinds.length - repairOrders
        cell.title = [repairOrders ? `${repairOrders} repair order${repairOrders === 1 ? "" : "s"}` : "", others ? `${others} ${others === 1 ? "appointment" : "appointments"}` : ""].filter(Boolean).join(", ")
      }
    }
    const schedule = () => { cancelAnimationFrame(frame); frame = requestAnimationFrame(paint) }
    paint()
    // Only added or removed elements are watched (not attributes), so painting never triggers itself.
    const observer = new MutationObserver(schedule)
    observer.observe(el, { childList: true, subtree: true })
    return () => { observer.disconnect(); cancelAnimationFrame(frame) }
  }, [box, tasks])
}

/** The library's own "New" button opens its event form. We use our Add task window instead, so this form only forwards there. */
function OpenAddWindow({ open, onClose, go }: EventFormProps & { go: () => void }) {
  useEffect(() => {
    if (!open) return
    go()
    onClose()
  }, [open, go, onClose])
  return null
}

const within = (outer: Range, inner: Range) => outer.from <= inner.from && inner.to <= outer.to

/**
 * Week, day, month and year views of the tasks for everyone, each titled with the person ("Juan: Replace hose"); the position and
 * employee filters narrow it. The employee filter is the per-person view, so the calendar has no people rows: the
 * library has no year view with them. Only the period on screen is loaded (and a week either side), and the calendar asks again
 * when you move to another period or change a filter, so a busy shop with many mechanics never hits the row limit by history alone.
 * Dragging a pending task to another day or time saves it through `rescheduleTask` (changing the person is done in Edit).
 * Clicking an empty cell or "New" opens the Add task window, a task opens its page.
 */
export function TaskCalendar({ initialTasks, initialTruncated, initialRange, people, initialDate, basePath }: {
  initialTasks: TaskRow[]
  initialTruncated: boolean
  /** The period `initialTasks` covers. */
  initialRange: Range
  people: Person[]
  initialDate: string
  /** The page's own address; `?task=new&date=…&for=…` on it opens the Add task window. */
  basePath: string
}) {
  const router = useRouter()
  const api = useRef<IlamyCalendarApi>(null)
  const [tasks, setTasks] = useState(initialTasks)
  const box = useRef<HTMLDivElement>(null)
  useYearDots(box, tasks)
  const [truncated, setTruncated] = useState(initialTruncated)
  const [peek, setPeek] = useState<TaskRow | null>(null)
  const [busy, setBusy] = useState(false)
  // The Add task window is opened from code, not from a link, so `PageLoading` does not see it: show the same pill here.
  const [opening, startOpening] = useTransition()
  const [employeeId, setEmployeeId] = useState("")
  const [position, setPosition] = useState<"" | PositionFilter>("")
  // What is loaded (period and filters) and what is on screen, in refs: they change on every move and must not re-render the calendar.
  const loaded = useRef<Range & { employeeId: string; position: string }>({ ...initialRange, employeeId: "", position: "" })
  const visible = useRef<Range>(initialRange)

  const addHref = (date: string) => listHref(basePath, { task: "new", date, for: employeeId || undefined })
  const openAdd = (date: string) => startOpening(() => router.push(addHref(date)))
  const firstNames = useMemo(() => new Map(people.map((p) => [p.id, p.name.split(" ")[0]])), [people])
  // Pending and completed tasks come first and a cancelled one last, so on a busy day the cancelled ones are the first to fall under "+N more".
  const events = useMemo(
    () => [...tasks].sort((a, b) => STATUS_RANK[a.status] - STATUS_RANK[b.status])
      .map((t) => toEvent(t, firstNames.get(t.employeeId) ?? t.employeeName.split(" ")[0])),
    [tasks, firstNames],
  )

  const load = useCallback(async (range: Range, emp: string, pos: string) => {
    setBusy(true)
    const result = await loadCalendarTasks({ from: range.from, to: range.to, employeeId: emp || undefined, position: pos ? (pos as PositionFilter) : undefined })
    setBusy(false)
    if (!result.ok) {
      toast.error("The calendar could not be loaded. Try again.")
      return
    }
    loaded.current = { ...range, employeeId: emp, position: pos }
    setTasks(result.tasks)
    setTruncated(result.truncated)
  }, [])

  /** The visible period plus a week either side (the month grid shows a few days of the next and previous month). */
  const padded = (start: dayjs.Dayjs, end: dayjs.Dayjs): Range => ({ from: start.subtract(7, "day").format("YYYY-MM-DD"), to: end.add(7, "day").format("YYYY-MM-DD") })

  function seen(start: dayjs.Dayjs, end: dayjs.Dayjs) {
    const range = padded(start, end)
    visible.current = range
    const have = loaded.current
    if (have.employeeId === employeeId && have.position === position && within(have, range)) return
    void load(range, employeeId, position)
  }

  // After a task is added or edited in a window, the page renders again with fresh tasks for its own period: load what is on screen again.
  const first = useRef(true)
  useEffect(() => {
    if (first.current) {
      first.current = false
      return
    }
    void load(visible.current, loaded.current.employeeId, loaded.current.position)
  }, [initialTasks, load])

  async function onEventUpdate(event: CalendarEvent) {
    const task = tasks.find((t) => t.id === String(event.id))
    if (!task) return
    const timed = !event.allDay
    setBusy(true)
    const result = await rescheduleTask({
      id: task.id,
      employeeId: task.employeeId,
      taskDate: event.start.format("YYYY-MM-DD"),
      startTime: timed ? event.start.format("HH:mm") : null,
      endTime: timed && !event.end.isSame(event.start) ? event.end.format("HH:mm") : null,
    })
    if (result.ok) toast.success(result.data.message)
    else toast.error(result.error)
    await load(visible.current, employeeId, position)
    router.refresh()
  }

  function changeFilters(emp: string, pos: "" | PositionFilter) {
    setEmployeeId(emp)
    setPosition(pos)
    void load(visible.current, emp, pos)
  }

  function onCellClick(info: CellInfo) {
    openAdd(info.start.format("YYYY-MM-DD"))
  }

  return (
    <div className="min-w-0 max-w-full space-y-3">
      <div className="flex flex-col gap-2 sm:flex-row">
        <SelectField
          value={position} onValueChange={(v) => changeFilters(employeeId, v as "" | PositionFilter)} className="w-full sm:w-48" aria-label="Position" emptyLabel="All positions"
          options={[{ value: "mechanic", label: "Mechanics" }, { value: "helper", label: "Helpers" }]}
        />
        <SelectField
          value={employeeId} onValueChange={(v) => changeFilters(v, position)} className="w-full sm:w-64" aria-label="Employee" emptyLabel="All employees"
          options={people.map((p) => ({ value: p.id, label: p.name, description: p.employeeNo }))}
        />
      </div>
      <ul className="flex flex-wrap items-center gap-x-5 gap-y-1 text-sm text-muted-foreground" aria-label="Key">
        {(Object.keys(KINDS) as Kind[]).map((kind) => (
          <li key={kind} className="flex items-center gap-2">
            <span className="inline-flex size-5 items-center justify-center rounded-full border bg-white" style={{ color: KINDS[kind].color }}>
              {(() => { const Icon = KINDS[kind].icon; return <Icon className="size-3.5" aria-hidden /> })()}
            </span>
            {KINDS[kind].label}
          </li>
        ))}
      </ul>
      {/* The day view is wide (every hour is a column), so it scrolls sideways inside this box and never widens the page. */}
      <div ref={box} className="w-full min-w-0 max-w-full overflow-x-auto rounded-md border [contain:inline-size]" aria-busy={busy}>
        <div className="h-[720px] min-w-[720px]">
          <IlamyCalendar
            ref={api}
            events={events}
            initialView="month"
            initialDate={initialDate}
            firstDayOfWeek="monday"
            onDateChange={(_date, range) => seen(range.start, range.end)}
            onEventClick={(event) => {
              // A click or tap shows the task's details first; "Open task" in that card goes to its page.
              const task = tasks.find((t) => t.id === String(event.id))
              if (task) setPeek(task)
              else router.push(`/scheduler/${event.id}`)
            }}
            onEventUpdate={onEventUpdate}
            onCellClick={onCellClick}
            renderEventForm={(props) => <OpenAddWindow {...props} go={() => openAdd(initialDate)} />}
            renderEvent={(event) => {
              const status = (event.data?.status as TaskRow["status"] | undefined) ?? "pending"
              return (
                <span className={`flex h-full w-full min-w-0 items-center gap-1 rounded-sm px-1 text-xs leading-tight ${status === "cancelled" ? "opacity-60" : ""}`} style={STATUS_STYLE[status]} data-status={status} title={String(event.data?.tip ?? "")}>
                  <KindIcon kind={event.data?.kind === "repair_order" ? "repair_order" : "other"} />
                  {/* Minimal: the person's first name in bold, the task after it in a lighter weight, on one line. A cancelled task is struck through, so the status never depends on color alone. */}
                  <span className={status === "cancelled" ? "truncate line-through" : "truncate"}>
                    <span className="font-semibold">{String(event.data?.who ?? "")}</span>
                    <span className="opacity-80"> {String(event.data?.what ?? event.title)}</span>
                  </span>
                </span>
              )
            }}
            hideExportButton
            eventAllow={(_drop, dragged) => dragged.editable !== false}
          />
        </div>
      </div>
      <Dialog open={Boolean(peek)} onOpenChange={(open) => { if (!open) setPeek(null) }}>
        <DialogContent className="sm:max-w-sm">
          {peek ? (
            <>
              <DialogHeader>
                <DialogTitle className="pr-8">{peek.title}</DialogTitle>
                <DialogDescription>{timeRange(peek.startTime, peek.endTime)} · {formatDate(peek.taskDate)}</DialogDescription>
              </DialogHeader>
              <div className="space-y-1 text-sm">
                <p>{peek.employeeName}</p>
                {peek.customerName ? <p>Customer: {peek.customerName}</p> : null}
                {peek.status !== "pending" ? <StatusBadge status={peek.status} /> : null}
              </div>
              <Button asChild className="min-h-10">
                <Link href={`/scheduler/${peek.id}`}>Open task</Link>
              </Button>
            </>
          ) : null}
        </DialogContent>
      </Dialog>
      {opening ? <LoadingPill /> : null}
      {truncated ? <p className="text-sm text-muted-foreground">Only the first tasks of this period are shown. Filter by position or employee, or look at a shorter period.</p> : null}
    </div>
  )
}
