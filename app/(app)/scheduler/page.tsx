import type { Metadata } from "next"
import Link from "next/link"
import { Suspense } from "react"
import { ChevronLeft, ChevronRight, Plus } from "lucide-react"
import { z } from "zod"
import { FilterSubmit, ListFilters } from "@/components/layout/list-filters"
import { PageHeader } from "@/components/layout/page-header"
import { PageSkeleton } from "@/components/layout/page-skeleton"
import { SelectField } from "@/components/layout/select-field"
import { UrlDialog } from "@/components/layout/url-dialog"
import { Button } from "@/components/ui/button"
import { DayList } from "@/features/scheduler/components/day-list"
import { SchedulerTabs } from "@/features/scheduler/components/scheduler-tabs"
import { MyWeek } from "@/features/scheduler/components/my-week"
import { TaskForm } from "@/features/scheduler/components/task-form"
import { WeekBoard } from "@/features/scheduler/components/week-board"
import { getBoard, getFormOptions } from "@/features/scheduler/scheduler.queries"
import { addDays, isIsoDate, mondayOf, weekLabel } from "@/features/scheduler/week"
import { todayInManila } from "@/lib/dates"
import { rolesFor } from "@/lib/dal/permissions"
import { requireRole } from "@/lib/dal/user"
import { firstParam, listHref, oneOf } from "@/lib/search-params"

export const metadata: Metadata = { title: "Scheduler" }

const STATUSES = ["pending", "completed", "cancelled"] as const
const POSITIONS = ["mechanic", "helper"] as const

async function SchedulerContent({ searchParams }: PageProps<"/scheduler">) {
  await requireRole(rolesFor("scheduler.view"))
  const sp = await searchParams
  const today = await todayInManila()
  const asked = firstParam(sp.week)
  const week = mondayOf(isIsoDate(asked) ? asked : today)
  const status = oneOf(sp.status, STATUSES)
  const employeeParam = z.uuid().safeParse(firstParam(sp.employee))
  const employee = employeeParam.success ? employeeParam.data : undefined

  const position = oneOf(sp.position, POSITIONS)

  const board = await getBoard({ week, status, employeeId: employee, position })
  const { days, canAssign } = board
  const dayAsked = firstParam(sp.day)
  const day = isIsoDate(dayAsked) && days.includes(dayAsked) ? dayAsked : days.includes(today) ? today : days[0]

  /** The board's own address with the filters kept; `extra` adds or replaces a parameter. */
  const link = (extra: Record<string, string | undefined> = {}) => listHref("/scheduler", { week, status, employee: canAssign ? employee : undefined, position: canAssign ? position : undefined, ...extra })
  const base = link()

  const taskOpen = canAssign && firstParam(sp.task) === "new"
  const options = taskOpen ? await getFormOptions() : null
  const dateParam = firstParam(sp.date)
  const defaultDate = isIsoDate(dateParam) ? dateParam : days.includes(today) ? today : days[0]
  const employeeDefault = z.uuid().safeParse(firstParam(sp.for))
  const filtered = Boolean(status || employee || position)

  return (
    <>
      <PageHeader
        title="Scheduler"
        description={canAssign ? "Who does what, day by day. Click a task to open it, or the + to add one." : "Your tasks for the week. Complete a task when it is done."}
        actions={canAssign ? <Button asChild><Link href={link({ task: "new", date: days.includes(today) ? today : days[0] })} scroll={false}><Plus /> Add task</Link></Button> : null}
      />

      {canAssign ? <SchedulerTabs active="board" /> : null}

      <div className="flex flex-wrap items-center gap-2">
        <Button asChild variant="outline" size="icon" aria-label="Previous week">
          <Link href={listHref("/scheduler", { week: addDays(week, -7), status, employee: canAssign ? employee : undefined, position: canAssign ? position : undefined })}><ChevronLeft /></Link>
        </Button>
        <Button asChild variant="outline" size="icon" aria-label="Next week">
          <Link href={listHref("/scheduler", { week: addDays(week, 7), status, employee: canAssign ? employee : undefined, position: canAssign ? position : undefined })}><ChevronRight /></Link>
        </Button>
        <Button asChild variant="outline"><Link href={listHref("/scheduler", { status, employee: canAssign ? employee : undefined, position: canAssign ? position : undefined })}>Today</Link></Button>
        <h2 className="ml-1 text-base font-semibold">{weekLabel(week)}</h2>
      </div>

      <ListFilters
        action="/scheduler"
        controls={
          <>
            <input type="hidden" name="week" value={week} />
            {canAssign ? (
              <SelectField
                name="position" defaultValue={position ?? ""} className="w-44" aria-label="Position" emptyLabel="All positions"
                options={[{ value: "mechanic", label: "Mechanics" }, { value: "helper", label: "Helpers" }]}
              />
            ) : null}
            {canAssign ? (
              <SelectField
                name="employee" defaultValue={employee ?? ""} className="w-56" aria-label="Employee" emptyLabel="All employees"
                options={board.people.map((p) => ({ value: p.id, label: p.name, description: p.employeeNo }))}
              />
            ) : null}
            <SelectField
              name="status" defaultValue={status ?? ""} className="w-44" aria-label="Status" emptyLabel="All statuses"
              options={[{ value: "pending", label: "Pending" }, { value: "completed", label: "Completed" }, { value: "cancelled", label: "Cancelled" }]}
            />
            <FilterSubmit icon="filter">Filter</FilterSubmit>
            {filtered ? <Button asChild variant="ghost"><Link href={listHref("/scheduler", { week })}>Clear</Link></Button> : null}
          </>
        }
      >
        {canAssign ? (
          <>
            <WeekBoard days={days} rows={board.rows} today={today} addHref={(date, emp) => link({ task: "new", date, for: emp })} />
            <DayList
              days={days} day={day} today={today} tasks={board.tasks}
              dayHref={(d) => link({ day: d })} addHref={(d) => link({ task: "new", date: d })}
            />
          </>
        ) : (
          <MyWeek days={days} tasks={board.tasks} today={today} />
        )}
        {board.truncated ? <p className="text-sm text-muted-foreground">Only the first tasks of this week are shown. Use the filters to narrow it down.</p> : null}
      </ListFilters>

      {canAssign ? (
        <UrlDialog open={taskOpen} closeHref={base} title="Add task" description="Choose one or more employees. Each of them gets the task.">
          {taskOpen && options ? (
            <TaskForm
              options={options} defaults={{ date: defaultDate, employeeId: employeeDefault.success ? employeeDefault.data : undefined }}
              nextHref={base} cancelHref={base}
            />
          ) : null}
        </UrlDialog>
      ) : null}
    </>
  )
}

export default function SchedulerPage(props: PageProps<"/scheduler">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <SchedulerContent {...props} />
    </Suspense>
  )
}
