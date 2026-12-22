import { Skeleton } from "@/components/ui/skeleton"
import { ServiceNoteEditor } from "@/features/scheduler/components/service-note-editor"
import { listTasksForRepairOrder } from "@/features/scheduler/scheduler.queries"
import { formatDate } from "@/lib/format"

/** What the report window shows while it loads. */
export function OrderReportSkeleton() {
  return (
    <div className="space-y-4" role="status" aria-label="Loading the report">
      <Skeleton className="h-4 w-1/3" /><Skeleton className="h-16 w-full" /><Skeleton className="h-4 w-1/4" /><Skeleton className="h-16 w-full" />
    </div>
  )
}

/**
 * The mechanics' report of a finished repair order: for every completed task, who did it, what the task was and the service note they
 * wrote. Back office only (the query checks the role). Cancelled tasks have no report and are left out.
 */
export async function OrderReport({ repairOrderId }: { repairOrderId: string }) {
  const tasks = (await listTasksForRepairOrder(repairOrderId)).filter((t) => t.status === "completed")
  if (tasks.length === 0) {
    return <p className="rounded-md border border-dashed p-6 text-center text-sm text-muted-foreground">No mechanic completed a task on this order, so there is no report.</p>
  }
  return (
    <ul className="space-y-4">
      {tasks.map((t) => (
        <li key={t.id} className="space-y-1 rounded-md border p-4">
          <div className="flex flex-wrap items-baseline justify-between gap-1">
            <span className="font-semibold text-primary">{t.employeeName}</span>
            <span className="text-xs text-muted-foreground">{formatDate(t.taskDate)}</span>
          </div>
          <div className="text-sm font-medium">{t.title}</div>
          <ServiceNoteEditor id={t.id} note={t.serviceNote} canEdit required={t.needsNote} />
        </li>
      ))}
    </ul>
  )
}
