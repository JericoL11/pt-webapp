import Link from "next/link"
import { Plus } from "lucide-react"
import { Button } from "@/components/ui/button"
import { TaskCard } from "@/features/scheduler/components/task-card"
import type { TaskRow } from "@/features/scheduler/scheduler.queries"
import { dayLong, dayShort, weekdayShort } from "@/features/scheduler/week"
import { cn } from "@/lib/utils"

/**
 * The board for a phone: the days of the week as tabs, and the chosen day's tasks grouped by employee. Back office only.
 * Shown below `md`; the grid (`WeekBoard`) takes over from there.
 */
export function DayList({
  days, day, today, tasks, dayHref, addHref,
}: {
  days: string[]
  day: string
  today: string
  tasks: TaskRow[]
  dayHref: (date: string) => string
  addHref: (date: string) => string
}) {
  const ofDay = tasks.filter((t) => t.taskDate === day)
  const byEmployee = new Map<string, TaskRow[]>()
  for (const t of ofDay) byEmployee.set(t.employeeName, [...(byEmployee.get(t.employeeName) ?? []), t])

  return (
    <div className="space-y-4 md:hidden">
      <nav aria-label="Days of the week" className="flex gap-1 overflow-x-auto border-b">
        {days.map((d) => (
          <Link
            key={d} href={dayHref(d)} scroll={false} aria-current={d === day ? "page" : undefined}
            className={cn(
              "-mb-px flex min-h-12 min-w-14 shrink-0 flex-col items-center justify-center border-b-2 px-2 text-xs font-medium",
              d === day ? "border-primary text-foreground" : "border-transparent text-muted-foreground",
              d === today && "text-primary"
            )}
          >
            <span>{weekdayShort(d)}</span>
            <span className="text-sm">{dayShort(d).replace(/^\w+ /, "")}</span>
          </Link>
        ))}
      </nav>
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-base font-semibold">{dayLong(day)}{day === today ? " · Today" : ""}</h2>
        <Button asChild size="sm"><Link href={addHref(day)} scroll={false}><Plus /> Add task</Link></Button>
      </div>
      {byEmployee.size === 0 ? (
        <p className="rounded-md border border-dashed p-6 text-center text-sm text-muted-foreground">No tasks on this day.</p>
      ) : (
        [...byEmployee].map(([name, list]) => (
          <section key={name} className="space-y-2">
            <h3 className="text-sm font-semibold text-primary">{name}</h3>
            {list.map((t) => <TaskCard key={t.id} task={t} />)}
          </section>
        ))
      )}
    </div>
  )
}
