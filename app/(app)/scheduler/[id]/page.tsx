import type { Metadata } from "next"
import Link from "next/link"
import { notFound } from "next/navigation"
import { Suspense } from "react"
import { CalendarDays, ClipboardCheck, Pencil } from "lucide-react"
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
import { TaskForm } from "@/features/scheduler/components/task-form"
import { ServiceNoteEditor } from "@/features/scheduler/components/service-note-editor"
import { TaskStatusButtons, TaskStatusMenu } from "@/features/scheduler/components/task-status-buttons"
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
  // Opened from a repair order's Scheduled tasks (?from=<repair order id>): the way back, and where Delete lands, is that order.
  const from = firstParam(sp.from)
  const cameFromOrder = Boolean(from && task.repairOrderId && from === task.repairOrderId && task.roNo && canAssign)
  const back = cameFromOrder ? `/repair-orders/${from}` : canAssign ? "/scheduler" : `/scheduler?week=${task.taskDate}`
  const base = `/scheduler/${task.id}`
  const fromParam = cameFromOrder ? from : undefined
  const here = listHref(base, { from: fromParam })
  const canEdit = pending && canAssign
  // A task of a completed or cancelled repair order is final: it cannot be reopened.
  const isLocked = task.roStatus === "completed" || task.roStatus === "cancelled"
  const editOpen = canEdit && tab !== "history" && firstParam(sp.edit) === "1"
  const options = editOpen ? await getFormOptions(task.repairOrderId, task.customerId) : null

  return (
    <>
      <PageBreadcrumb
        items={cameFromOrder
          ? [{ label: "Repair orders", href: "/repair-orders" }, { label: task.roNo ?? "Repair order", href: back }, { label: task.title }]
          : [{ label: "Scheduler", href: back }, { label: task.title }]}
      />
      <PageHeader
        title={task.title}
        description={`${formatDate(task.taskDate)} · ${task.employeeName}`}
        actions={
          <>
            {canEdit ? (
              <Button asChild variant="outline">
                <Link href={listHref(base, { edit: "1", from: fromParam })} scroll={false}><Pencil /> Edit</Link>
              </Button>
            ) : null}
            {canAssign ? (
              <TaskStatusMenu
                id={task.id} status={task.status} canComplete={can(user.role, "scheduler.view")} canCancel={can(user.role, "scheduler.cancel")}
                needsNote={task.needsNote} canDelete={canEdit} deleteNext={back} canReopen={!isLocked}
              />
            ) : (
              <TaskStatusButtons id={task.id} status={task.status} canComplete={can(user.role, "scheduler.view")} canCancel={can(user.role, "scheduler.cancel")} needsNote={task.needsNote} canReopen={!isLocked} />
            )}
          </>
        }
      />
      <div className="flex flex-wrap items-center gap-2">
        <StatusBadge status={task.status} />
      </div>
      <RecordTabs
        tabs={[
          { label: "Details", href: here, active: tab !== "history" },
          { label: "History", href: listHref(base, { tab: "history", from: fromParam }), active: tab === "history" },
        ]}
      />
      {tab === "history" ? (
        <Suspense fallback={<PageSkeleton />}>
          <RecordHistory tableName="schedule_tasks" recordId={task.id} />
        </Suspense>
      ) : (
        <div className="space-y-6">
        <SectionCard title="Task" icon={CalendarDays}>
          <dl className="grid gap-4 sm:grid-cols-2">
            <Detail label="Date">{formatDate(task.taskDate)}</Detail>
            <Detail label="Time">{timeRange(task.startTime, task.endTime)}</Detail>
            <Detail label="Employee">{task.employeeName}{task.employeeNo ? ` · ${task.employeeNo}` : ""}</Detail>
            {task.repairOrderId && task.roNo ? (
              <Detail label="Source">
                Repair order{" "}
                {canAssign ? (
                  <Link href={`/repair-orders/${task.repairOrderId}`} className="font-mono text-xs font-medium text-primary underline underline-offset-4 hover:text-primary/80">{task.roNo}</Link>
                ) : (
                  <span className="font-mono text-xs">{task.roNo}</span>
                )}
                {task.customerName && canAssign ? ` · ${task.customerName}` : ""}
              </Detail>
            ) : null}
            {!task.repairOrderId && task.customerName ? <Detail label="Customer">{task.customerName}</Detail> : null}
            <Detail label="Where">{task.location}</Detail>
            <Detail label="Notes">{task.notes}</Detail>
          </dl>
        </SectionCard>
        {task.needsNote || task.serviceNote ? (
          <SectionCard title="Report summary" icon={ClipboardCheck}>
            {task.status === "completed" ? (
              <ServiceNoteEditor
                id={task.id} note={task.serviceNote} required={task.needsNote} heading={`Service note · ${task.employeeName}`}
                canEdit={canAssign || task.employeeId === user.employeeId}
              />
            ) : (
              <p className="text-sm text-muted-foreground">
                {task.status === "cancelled" ? "The task was cancelled, so there is no report." : "The mechanic's report appears here once the task is completed."}
              </p>
            )}
          </SectionCard>
        ) : null}
        </div>
      )}

      {canEdit ? (
        <UrlDialog open={editOpen} closeHref={here} title="Edit task" description="Change the task. Your changes are recorded in the History.">
          {editOpen && options ? (
            <TaskForm
              task={task} options={options} defaults={{ date: task.taskDate }} nextHref={here} cancelHref={here}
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
