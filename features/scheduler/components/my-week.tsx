import { CalendarCheck } from "lucide-react"
import { SectionCard } from "@/components/layout/section-card"
import { TaskCard } from "@/features/scheduler/components/task-card"
import { TaskStatusButtons } from "@/features/scheduler/components/task-status-buttons"
import type { TaskRow } from "@/features/scheduler/scheduler.queries"
import { dayLong } from "@/features/scheduler/week"
import { cn } from "@/lib/utils"

/**
 * What Staff see: only their own tasks (the database filters them). Today comes first, with a Complete button on each task,
 * then the rest of the week day by day.
 */
export function MyWeek({ days, tasks, today }: { days: string[]; tasks: TaskRow[]; today: string }) {
  const todays = tasks.filter((t) => t.taskDate === today)
  const others = days.filter((d) => d !== today).map((d) => ({ day: d, list: tasks.filter((t) => t.taskDate === d) })).filter((g) => g.list.length > 0)

  return (
    <div className="space-y-6">
      {days.includes(today) ? (
        <SectionCard title={`My tasks today (${todays.length})`} icon={CalendarCheck}>
          {todays.length === 0 ? (
            <p className="rounded-md border border-dashed p-6 text-center text-sm text-muted-foreground">Nothing is assigned to you today.</p>
          ) : (
            <ul className="space-y-3">
              {todays.map((t) => (
                <li key={t.id} className="flex flex-col gap-2 sm:flex-row sm:items-start">
                  <div className="flex-1"><TaskCard task={t} /></div>
                  <div className="flex gap-2"><TaskStatusButtons id={t.id} status={t.status} canComplete canCancel={false} needsNote={t.needsNote} /></div>
                </li>
              ))}
            </ul>
          )}
        </SectionCard>
      ) : null}

      {others.length === 0 && !days.includes(today) ? (
        <p className="rounded-md border border-dashed p-8 text-center text-sm text-muted-foreground">Nothing is assigned to you this week.</p>
      ) : null}
      {others.map(({ day, list }) => (
        <section key={day} className="space-y-2">
          <h2 className={cn("text-sm font-semibold text-primary")}>{dayLong(day)}</h2>
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">{list.map((t) => <TaskCard key={t.id} task={t} />)}</div>
        </section>
      ))}
    </div>
  )
}
