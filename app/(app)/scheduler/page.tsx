import type { Metadata } from "next"
import Link from "next/link"
import { Suspense } from "react"
import dayjs from "dayjs"
import { ChevronLeft, ChevronRight, Plus } from "lucide-react"
import { z } from "zod"
import { FilterSubmit, ListFilters } from "@/components/layout/list-filters"
import { PageHeader } from "@/components/layout/page-header"
import { PageSkeleton } from "@/components/layout/page-skeleton"
import { SelectField } from "@/components/layout/select-field"
import { UrlDialog } from "@/components/layout/url-dialog"
import { Button } from "@/components/ui/button"
import { MyWeek } from "@/features/scheduler/components/my-week"
import { TaskCalendar } from "@/features/scheduler/components/task-calendar"
import { TaskForm } from "@/features/scheduler/components/task-form"
import { getCalendarPeople, getCalendarTasks, getFormOptions, getMyWeek } from "@/features/scheduler/scheduler.queries"
import { addDays, isIsoDate, mondayOf, weekLabel } from "@/features/scheduler/week"
import { todayInManila } from "@/lib/dates"
import { can, rolesFor } from "@/lib/dal/permissions"
import { requireRole } from "@/lib/dal/user"
import { firstParam, listHref, oneOf } from "@/lib/search-params"

export const metadata: Metadata = { title: "Scheduler" }

const BASE = "/scheduler"
const STATUSES = ["pending", "completed", "cancelled"] as const

/** Back office: everyone's tasks on the calendar (day, week, month, year). It loads the period on screen and again as you move. */
async function CalendarView({ searchParams }: PageProps<"/scheduler">) {
  await requireRole(rolesFor("scheduler.assign"))
  const sp = await searchParams
  const today = await todayInManila()
  const monthStart = dayjs(today).startOf("month")
  const initialRange = { from: monthStart.subtract(14, "day").format("YYYY-MM-DD"), to: monthStart.endOf("month").add(14, "day").format("YYYY-MM-DD") }
  const [{ tasks, truncated }, people] = await Promise.all([getCalendarTasks(initialRange.from, initialRange.to), getCalendarPeople()])

  const taskOpen = firstParam(sp.task) === "new"
  const options = taskOpen ? await getFormOptions() : null
  const dateParam = firstParam(sp.date)
  const defaultDate = isIsoDate(dateParam) ? dateParam : today
  const employeeDefault = z.uuid().safeParse(firstParam(sp.for))

  return (
    <>
      <PageHeader
        title="Scheduler"
        description="Everyone's tasks by day, week, month or year. Drag a pending task to move it, or click an empty day to add one."
        actions={<Button asChild><Link href={listHref(BASE, { task: "new" })} scroll={false}><Plus /> Add task</Link></Button>}
      />
      <TaskCalendar initialTasks={tasks} initialTruncated={truncated} initialRange={initialRange} people={people} initialDate={today} basePath={BASE} />
      <UrlDialog open={taskOpen} closeHref={BASE} title="Add task" description="Choose one or more employees. Each of them gets the task.">
        {taskOpen && options ? (
          <TaskForm
            options={options} defaults={{ date: defaultDate, employeeId: employeeDefault.success ? employeeDefault.data : undefined }}
            nextHref={BASE} cancelHref={BASE}
          />
        ) : null}
      </UrlDialog>
    </>
  )
}

/** Staff: only their own tasks (the database filters them), today first with a Complete button, then the week. */
async function MyTasksView({ searchParams }: PageProps<"/scheduler">) {
  const sp = await searchParams
  const today = await todayInManila()
  const asked = firstParam(sp.week)
  const week = mondayOf(isIsoDate(asked) ? asked : today)
  const status = oneOf(sp.status, STATUSES)
  const { days, tasks, truncated } = await getMyWeek({ week, status })

  return (
    <>
      <PageHeader title="Scheduler" description="Your tasks for the week. Complete a task when it is done." />
      <div className="flex flex-wrap items-center gap-2">
        <Button asChild variant="outline" size="icon" aria-label="Previous week"><Link href={listHref(BASE, { week: addDays(week, -7), status })}><ChevronLeft /></Link></Button>
        <Button asChild variant="outline" size="icon" aria-label="Next week"><Link href={listHref(BASE, { week: addDays(week, 7), status })}><ChevronRight /></Link></Button>
        <Button asChild variant="outline"><Link href={listHref(BASE, { status })}>Today</Link></Button>
        <h2 className="ml-1 text-base font-semibold">{weekLabel(week)}</h2>
      </div>
      <ListFilters
        action={BASE}
        controls={
          <>
            <input type="hidden" name="week" value={week} />
            <SelectField
              name="status" defaultValue={status ?? ""} className="w-44" aria-label="Status" emptyLabel="All statuses"
              options={[{ value: "pending", label: "Pending" }, { value: "completed", label: "Completed" }, { value: "cancelled", label: "Cancelled" }]}
            />
            <FilterSubmit icon="filter">Filter</FilterSubmit>
            {status ? <Button asChild variant="ghost"><Link href={listHref(BASE, { week })}>Clear</Link></Button> : null}
          </>
        }
      >
        <MyWeek days={days} tasks={tasks} today={today} />
        {truncated ? <p className="text-sm text-muted-foreground">Only the first tasks of this week are shown. Use the filters to narrow it down.</p> : null}
      </ListFilters>
    </>
  )
}

async function SchedulerContent(props: PageProps<"/scheduler">) {
  const user = await requireRole(rolesFor("scheduler.view"))
  return can(user.role, "scheduler.assign") ? <CalendarView {...props} /> : <MyTasksView {...props} />
}

export default function SchedulerPage(props: PageProps<"/scheduler">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <SchedulerContent {...props} />
    </Suspense>
  )
}
