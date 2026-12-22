import Link from "next/link"
import { CalendarDays, Plus } from "lucide-react"
import { SectionCard } from "@/components/layout/section-card"
import { StatusBadge } from "@/components/layout/status-badge"
import { ViewDetailsButton } from "@/components/layout/view-details-button"
import { Button } from "@/components/ui/button"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { TaskReportButton } from "@/features/scheduler/components/task-report-button"
import { TaskStatusMenu } from "@/features/scheduler/components/task-status-buttons"
import { listTasksForRepairOrder } from "@/features/scheduler/scheduler.queries"
import { timeRange } from "@/features/scheduler/week"
import { formatDate } from "@/lib/format"

/** The scheduled tasks of one repair order. Back office only: Staff see their own tasks on the Scheduler page. */
export async function RepairOrderTasks({ repairOrderId, addHref, orderPending, canCancel }: { repairOrderId: string; /** May the person cancel or complete the order's tasks from here (back office). */ canCancel: boolean; /** True while the order is pending: a pending task then stops it from being completed, and the section says so. */ orderPending: boolean; /** The repair order's own address with `?task=new` (opens a window), or null when the person may not add. */ addHref: string | null }) {
  const rows = await listTasksForRepairOrder(repairOrderId)
  const open = rows.filter((t) => t.status === "pending").length
  // Tasks can be reopened only while the order is open (pending).
  const orderOpen = orderPending

  return (
    <SectionCard
      title={`Scheduled tasks (${rows.length})`}
      icon={CalendarDays}
      actions={
        addHref ? (
          <Button asChild variant="secondary">
            <Link href={addHref} scroll={false}><Plus /> Add task</Link>
          </Button>
        ) : null
      }
    >
      {rows.length === 0 ? (
        <p className="rounded-md border border-dashed p-6 text-center text-sm text-muted-foreground">No tasks are scheduled for this repair order.</p>
      ) : (
        <div className="overflow-hidden rounded-md border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Task</TableHead>
                <TableHead>Employee</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="w-32 text-right">Action</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((t) => (
                <TableRow key={t.id}>
                  <TableCell>
                    <Link href={`/scheduler/${t.id}?from=${repairOrderId}`} className="font-medium underline-offset-4 hover:underline">{t.title}</Link>
                    <div className="text-xs text-muted-foreground">{formatDate(t.taskDate)} · {timeRange(t.startTime, t.endTime)}</div>
                  </TableCell>
                  <TableCell className="text-sm">{t.employeeName}</TableCell>
                  <TableCell><StatusBadge status={t.status} /></TableCell>
                  <TableCell>
                    <div className="flex items-center justify-end gap-1">
                      <ViewDetailsButton href={`/scheduler/${t.id}?from=${repairOrderId}`} name={t.title} />
                      <TaskReportButton
                        id={t.id} status={t.status} title={t.title} date={formatDate(t.taskDate)} employeeName={t.employeeName}
                        note={t.serviceNote} required={t.needsNote} canEdit
                      />
                      <TaskStatusMenu id={t.id} status={t.status} canComplete canCancel={canCancel} needsNote={t.needsNote} canReopen={orderOpen} canDelete deleteNext={`/repair-orders/${repairOrderId}`} compact />
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
      {orderPending && open > 0 ? (
        <p className="text-sm text-muted-foreground">
          This order cannot be completed until its {open} pending {open === 1 ? "task is" : "tasks are"} completed or cancelled. Cancelling the order cancels them.
        </p>
      ) : null}
    </SectionCard>
  )
}
