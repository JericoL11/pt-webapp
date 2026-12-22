import type { Metadata } from "next"
import Link from "next/link"
import { Suspense } from "react"
import { Plus } from "lucide-react"
import { z } from "zod"
import { PageHeader } from "@/components/layout/page-header"
import { PageSkeleton } from "@/components/layout/page-skeleton"
import { UrlDialog } from "@/components/layout/url-dialog"
import { Button } from "@/components/ui/button"
import { SchedulerTabs } from "@/features/scheduler/components/scheduler-tabs"
import { TaskCalendar } from "@/features/scheduler/components/task-calendar"
import { TaskForm } from "@/features/scheduler/components/task-form"
import { getCalendarTasks, getFormOptions } from "@/features/scheduler/scheduler.queries"
import { addDays, isIsoDate } from "@/features/scheduler/week"
import { todayInManila } from "@/lib/dates"
import { rolesFor } from "@/lib/dal/permissions"
import { requireRole } from "@/lib/dal/user"
import { firstParam, listHref } from "@/lib/search-params"

export const metadata: Metadata = { title: "Calendar" }

const BASE = "/scheduler/calendar"

async function CalendarContent({ searchParams }: PageProps<"/scheduler/calendar">) {
  await requireRole(rolesFor("scheduler.assign"))
  const sp = await searchParams
  const today = await todayInManila()
  // A year either side of today, so the month and year views can be paged through without another request.
  const { tasks, people, truncated } = await getCalendarTasks(addDays(today, -400), addDays(today, 400))

  const taskOpen = firstParam(sp.task) === "new"
  const options = taskOpen ? await getFormOptions() : null
  const dateParam = firstParam(sp.date)
  const defaultDate = isIsoDate(dateParam) ? dateParam : today
  const employeeDefault = z.uuid().safeParse(firstParam(sp.for))

  return (
    <>
      <TaskCalendar tasks={tasks} people={people} initialDate={today} basePath={BASE} />
      {truncated ? <p className="text-sm text-muted-foreground">Only the first tasks are shown. Use the Board to look at one week.</p> : null}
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

export default function CalendarPage(props: PageProps<"/scheduler/calendar">) {
  return (
    <>
      <PageHeader
        title="Scheduler"
        description="Everyone's tasks by week, month or year. Drag a pending task to move it, or click an empty day to add one."
        actions={<Button asChild><Link href={listHref(BASE, { task: "new" })} scroll={false}><Plus /> Add task</Link></Button>}
      />
      <SchedulerTabs active="calendar" />
      <Suspense fallback={<PageSkeleton />}>
        <CalendarContent {...props} />
      </Suspense>
    </>
  )
}
