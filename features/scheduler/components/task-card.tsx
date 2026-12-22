import Link from "next/link"
import { MapPin } from "lucide-react"
import { StatusBadge } from "@/components/layout/status-badge"
import type { TaskRow } from "@/features/scheduler/scheduler.queries"
import { timeRange } from "@/features/scheduler/week"
import { cn } from "@/lib/utils"

/**
 * One task on the board or in a list: the time, the title, the repair order number and the place. It opens the task's page.
 * A pending task shows no badge (that is the normal state); a completed or cancelled one shows its word, never color alone.
 */
export function TaskCard({ task, showEmployee }: { task: TaskRow; showEmployee?: boolean }) {
  return (
    <Link
      href={`/scheduler/${task.id}`}
      className={cn(
        "block min-h-10 rounded-md border bg-card p-2 text-sm transition-colors hover:border-primary/40 hover:bg-primary/5",
        task.status === "cancelled" && "text-muted-foreground"
      )}
    >
      <div className="flex flex-wrap items-center justify-between gap-1">
        <span className="text-xs font-semibold text-primary">{timeRange(task.startTime, task.endTime)}</span>
        {task.status !== "pending" ? <StatusBadge status={task.status} /> : null}
      </div>
      <div className={cn("font-medium break-words", task.status === "cancelled" && "line-through")}>{task.title}</div>
      {showEmployee ? <div className="text-xs text-muted-foreground">{task.employeeName}</div> : null}
      {task.roNo ? <div className="font-mono text-xs text-muted-foreground">{task.roNo}</div> : null}
      {task.location ? <div className="flex items-center gap-1 text-xs text-muted-foreground"><MapPin className="size-3 shrink-0" aria-hidden />{task.location}</div> : null}
    </Link>
  )
}
