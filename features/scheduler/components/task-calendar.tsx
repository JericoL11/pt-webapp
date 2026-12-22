"use client"

import { useRouter } from "next/navigation"
import { useEffect, useMemo, useState, useTransition } from "react"
import dayjs from "dayjs"
import { IlamyCalendar, type CalendarEvent, type CellInfo, type EventFormProps } from "@ilamy/calendar"
import { toast } from "sonner"
import { SelectField } from "@/components/layout/select-field"
import { rescheduleTask } from "@/features/scheduler/scheduler.actions"
import type { TaskRow } from "@/features/scheduler/scheduler.queries"
import { hhmm } from "@/features/scheduler/week"
import { listHref } from "@/lib/search-params"

type Person = { id: string; employeeNo: string; name: string }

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

/**
 * Week, day, month and year views of the tasks for everyone, each titled with the person ("Juan: Replace hose"); the employee
 * filter narrows it to one person. The Board is the per-person view (a row for each mechanic), so the calendar has no people
 * rows: the library has no year view with them. Dragging a pending task to another day or time saves it through `rescheduleTask`
 * (changing the person is done in Edit). Clicking an empty cell or "New" opens the Add task window, a task opens its page.
 */
export function TaskCalendar({ tasks, people, initialDate, basePath }: {
  tasks: TaskRow[]
  people: Person[]
  initialDate: string
  /** The page's own address; `?task=new&date=…&for=…` on it opens the Add task window. */
  basePath: string
}) {
  const router = useRouter()
  const addHref = (date: string, employeeId?: string) => listHref(basePath, { task: "new", date, for: employeeId })
  const [, startTransition] = useTransition()
  const [busy, setBusy] = useState(false)
  const [employeeId, setEmployeeId] = useState("")
  const firstNames = useMemo(() => new Map(people.map((p) => [p.id, p.name.split(" ")[0]])), [people])
  const events = useMemo(
    () => tasks.filter((t) => !employeeId || t.employeeId === employeeId).map((t) => toEvent(t, firstNames.get(t.employeeId) ?? t.employeeName.split(" ")[0])),
    [tasks, employeeId, firstNames]
  )

  function onEventUpdate(event: CalendarEvent) {
    const task = tasks.find((t) => t.id === String(event.id))
    if (!task) return
    const timed = !event.allDay
    setBusy(true)
    startTransition(async () => {
      const result = await rescheduleTask({
        id: String(event.id),
        employeeId: task.employeeId,
        taskDate: event.start.format("YYYY-MM-DD"),
        startTime: timed ? event.start.format("HH:mm") : null,
        endTime: timed && !event.end.isSame(event.start) ? event.end.format("HH:mm") : null,
      })
      setBusy(false)
      if (result.ok) toast.success(result.data.message)
      else toast.error(result.error)
      router.refresh()
    })
  }

  function onCellClick(info: CellInfo) {
    router.push(addHref(info.start.format("YYYY-MM-DD"), employeeId || undefined))
  }

  return (
    <div className="min-w-0 max-w-full space-y-3">
      <SelectField
        value={employeeId} onValueChange={setEmployeeId} className="w-full sm:w-64" aria-label="Employee" emptyLabel="All employees"
        options={people.map((p) => ({ value: p.id, label: p.name, description: p.employeeNo }))}
      />
      {/* The day view is wide (every hour is a column), so it scrolls sideways inside this box and never widens the page. */}
      <div className="w-full min-w-0 max-w-full overflow-x-auto rounded-md border [contain:inline-size]" aria-busy={busy}>
        <div className="h-[720px] min-w-[720px]">
          <IlamyCalendar
            events={events}
            initialView="month"
            initialDate={initialDate}
            firstDayOfWeek="monday"
            onEventClick={(event) => router.push(`/scheduler/${event.id}`)}
            onEventUpdate={onEventUpdate}
            onCellClick={onCellClick}
            renderEventForm={(props) => <OpenAddWindow {...props} go={() => router.push(addHref(initialDate))} />}
            hideExportButton
            eventAllow={(_drop, dragged) => dragged.editable !== false}
          />
        </div>
      </div>
    </div>
  )
}
