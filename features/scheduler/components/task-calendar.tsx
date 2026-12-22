"use client"

import { useRouter } from "next/navigation"
import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import dayjs from "dayjs"
import { IlamyCalendar, type CalendarEvent, type CellInfo, type EventFormProps, type IlamyCalendarApi } from "@ilamy/calendar"
import { toast } from "sonner"
import { SelectField } from "@/components/layout/select-field"
import { loadCalendarTasks, rescheduleTask } from "@/features/scheduler/scheduler.actions"
import type { PositionFilter, TaskRow } from "@/features/scheduler/scheduler.queries"
import { hhmm } from "@/features/scheduler/week"
import { listHref } from "@/lib/search-params"

type Person = { id: string; employeeNo: string; name: string }
type Range = { from: string; to: string }

/** The same colors as `StatusBadge` (design tokens, never a hex here), so a task reads the same on the calendar and in a list. */
const STATUS_COLORS: Record<TaskRow["status"], { backgroundColor: string; color: string }> = {
  pending: { backgroundColor: "var(--status-pending)", color: "var(--status-pending-foreground)" },
  completed: { backgroundColor: "var(--status-completed)", color: "var(--status-completed-foreground)" },
  cancelled: { backgroundColor: "var(--status-cancelled)", color: "var(--status-cancelled-foreground)" },
}

/** A task as a calendar event. A task with no time is an all-day event. Dates are the shop's wall-clock time, never converted. */
function toEvent(t: TaskRow, who: string): CalendarEvent {
  const timed = Boolean(t.startTime)
  const start = dayjs(`${t.taskDate}T${timed ? hhmm(t.startTime!) : "00:00"}`)
  const end = timed ? dayjs(`${t.taskDate}T${hhmm(t.endTime ?? t.startTime!)}`).add(t.endTime ? 0 : 1, "hour") : start
  return {
    id: t.id, title: `${who}: ${t.title}`, start, end, allDay: !timed,
    ...STATUS_COLORS[t.status],
    // Only a pending task can be moved: the database refuses anything else.
    editable: t.status === "pending",
  }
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
 * employee filters narrow it. The Board is the per-person view (a row for each mechanic), so the calendar has no people rows: the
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
  const [truncated, setTruncated] = useState(initialTruncated)
  const [busy, setBusy] = useState(false)
  const [employeeId, setEmployeeId] = useState("")
  const [position, setPosition] = useState<"" | PositionFilter>("")
  // What is loaded (period and filters) and what is on screen, in refs: they change on every move and must not re-render the calendar.
  const loaded = useRef<Range & { employeeId: string; position: string }>({ ...initialRange, employeeId: "", position: "" })
  const visible = useRef<Range>(initialRange)

  const addHref = (date: string) => listHref(basePath, { task: "new", date, for: employeeId || undefined })
  const firstNames = useMemo(() => new Map(people.map((p) => [p.id, p.name.split(" ")[0]])), [people])
  const events = useMemo(() => tasks.map((t) => toEvent(t, firstNames.get(t.employeeId) ?? t.employeeName.split(" ")[0])), [tasks, firstNames])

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
    router.push(addHref(info.start.format("YYYY-MM-DD")))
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
      {/* The day view is wide (every hour is a column), so it scrolls sideways inside this box and never widens the page. */}
      <div className="w-full min-w-0 max-w-full overflow-x-auto rounded-md border [contain:inline-size]" aria-busy={busy}>
        <div className="h-[720px] min-w-[720px]">
          <IlamyCalendar
            ref={api}
            events={events}
            initialView="month"
            initialDate={initialDate}
            firstDayOfWeek="monday"
            onDateChange={(_date, range) => seen(range.start, range.end)}
            onEventClick={(event) => router.push(`/scheduler/${event.id}`)}
            onEventUpdate={onEventUpdate}
            onCellClick={onCellClick}
            renderEventForm={(props) => <OpenAddWindow {...props} go={() => router.push(addHref(initialDate))} />}
            hideExportButton
            eventAllow={(_drop, dragged) => dragged.editable !== false}
          />
        </div>
      </div>
      {truncated ? <p className="text-sm text-muted-foreground">Only the first tasks of this period are shown. Filter by position or employee, or look at a shorter period.</p> : null}
    </div>
  )
}
