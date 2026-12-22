import type { Metadata } from "next"
import Link from "next/link"
import { notFound } from "next/navigation"
import { Suspense } from "react"
import { CalendarDays, Pencil } from "lucide-react"
import { z } from "zod"
import { PageBreadcrumb } from "@/components/layout/page-breadcrumb"
import { PageHeader } from "@/components/layout/page-header"
import { PageSkeleton } from "@/components/layout/page-skeleton"
import { RecordTabs } from "@/components/layout/record-tabs"
import { SectionCard } from "@/components/layout/section-card"
import { StatusBadge } from "@/components/layout/status-badge"
import { UrlDialog } from "@/components/layout/url-dialog"
import { Button } from "@/components/ui/button"
import { RecordHistory } from "@/features/audit/record-history"
import { DeleteTaskButton } from "@/features/scheduler/components/delete-task-button"
import { TaskForm } from "@/features/scheduler/components/task-form"
import { TaskStatusButtons } from "@/features/scheduler/components/task-status-buttons"
import { getFormOptions, getTask } from "@/features/scheduler/scheduler.queries"
import { timeRange } from "@/features/scheduler/week"
import { can, rolesFor } from "@/lib/dal/permissions"
import { requireRole } from "@/lib/dal/user"
import { formatDate } from "@/lib/format"
import { firstParam, listHref, oneOf } from "@/lib/search-params"

export const metadata: Metadata = { title: "Task" }

function Detail({ label, children, className }: { label: string; children: React.ReactNode; className?: string }) {
  return (
    <div className={className}>
      <dt className="text-sm font-semibold text-primary">{label}</dt>
      <dd className="text-sm whitespace-pre-line">{children || "—"}</dd>
    </div>
  )
}

async function TaskContent({ params, searchParams }: PageProps<"/scheduler/[id]">) {
  const user = await requireRole(rolesFor("scheduler.view"))
  const id = z.uuid().safeParse((await params).id)
  if (!id.success) notFound()
  const task = await getTask(id.data)
  if (!task) notFound()

  const sp = await searchParams
  const tab = oneOf(sp.tab, ["history"] as const)
  const pending = task.status === "pending"
  const canAssign = can(user.role, "scheduler.assign")
  // The way back, and where Delete lands: the Scheduler (the calendar for back office, the person's week for Staff).
  const back = canAssign ? "/scheduler" : `/scheduler?week=${task.taskDate}`
  const base = `/scheduler/${task.id}`
  const canEdit = pending && canAssign
  const editOpen = canEdit && tab !== "history" && firstParam(sp.edit) === "1"
  const options = editOpen ? await getFormOptions(task.repairOrderId) : null

  return (
    <>
      <PageBreadcrumb items={[{ label: "Scheduler", href: back }, { label: task.title }]} />
      <PageHeader
        title={task.title}
        description={`${formatDate(task.taskDate)} · ${task.employeeName}`}
        actions={
          <>
            {canEdit ? (
              <Button asChild variant="outline">
                <Link href={listHref(base, { edit: "1" })} scroll={false}><Pencil /> Edit</Link>
              </Button>
            ) : null}
            <TaskStatusButtons id={task.id} status={task.status} canComplete={can(user.role, "scheduler.view")} canCancel={can(user.role, "scheduler.cancel")} needsNote={task.needsNote} />
            {canEdit ? <DeleteTaskButton id={task.id} nextHref={back} /> : null}
          </>
        }
      />
      <div className="flex flex-wrap items-center gap-2">
        <StatusBadge status={task.status} />
      </div>
      <RecordTabs
        tabs={[
          { label: "Details", href: base, active: tab !== "history" },
          { label: "History", href: listHref(base, { tab: "history" }), active: tab === "history" },
        ]}
      />
      {tab === "history" ? (
        <Suspense fallback={<PageSkeleton />}>
          <RecordHistory tableName="schedule_tasks" recordId={task.id} />
        </Suspense>
      ) : (
        <SectionCard title="Task" icon={CalendarDays}>
          <dl className="grid gap-4 sm:grid-cols-2">
            <Detail label="Date">{formatDate(task.taskDate)}</Detail>
            <Detail label="Time">{timeRange(task.startTime, task.endTime)}</Detail>
            <Detail label="Employee">{task.employeeName}{task.employeeNo ? ` · ${task.employeeNo}` : ""}</Detail>
            <Detail label="Repair order">
              {task.roNo && task.repairOrderId && canAssign ? (
                <>
                  <Link href={`/repair-orders/${task.repairOrderId}`} className="font-mono text-xs underline-offset-4 hover:underline">{task.roNo}</Link>
                  {task.customerName ? ` · ${task.customerName}` : ""}
                </>
              ) : (task.roNo ?? "")}
            </Detail>
            <Detail label="Where">{task.location}</Detail>
            <Detail label="Notes">{task.notes}</Detail>
            {task.serviceNote ? <Detail label="Service note" className="sm:col-span-2">{task.serviceNote}</Detail> : null}
          </dl>
        </SectionCard>
      )}

      {canEdit ? (
        <UrlDialog open={editOpen} closeHref={base} title="Edit task" description="Change the task. Your changes are recorded in the History.">
          {editOpen && options ? (
            <TaskForm
              task={task} options={options} defaults={{ date: task.taskDate }} nextHref={base} cancelHref={base}
            />
          ) : null}
        </UrlDialog>
      ) : null}
    </>
  )
}

export default function TaskPage(props: PageProps<"/scheduler/[id]">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <TaskContent {...props} />
    </Suspense>
  )
}
