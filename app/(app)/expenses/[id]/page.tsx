import type { Metadata } from "next"
import Link from "next/link"
import { notFound } from "next/navigation"
import { Suspense } from "react"
import { CalendarClock, ClipboardCheck, Paperclip, Pencil, Receipt } from "lucide-react"
import { z } from "zod"
import { CreatedAt } from "@/components/layout/created-at"
import { Detail } from "@/components/layout/detail"
import { HelpInfo } from "@/components/layout/help-info"
import { PageBreadcrumb } from "@/components/layout/page-breadcrumb"
import { PageHeader } from "@/components/layout/page-header"
import { PageSkeleton } from "@/components/layout/page-skeleton"
import { RecordTabs } from "@/components/layout/record-tabs"
import { SectionCard } from "@/components/layout/section-card"
import { StatusBadge } from "@/components/layout/status-badge"
import { UrlDialog } from "@/components/layout/url-dialog"
import { Button } from "@/components/ui/button"
import { RecordHistory } from "@/features/audit/record-history"
import { DailyRateHoursForm } from "@/features/expenses/components/daily-rate-hours-form"
import { ExpenseAttachments } from "@/features/expenses/components/expense-attachments"
import { ExpenseStatusMenu } from "@/features/expenses/components/expense-status-buttons"
import { SummaryNoteEditor } from "@/features/expenses/components/summary-note-editor"
import { dailyRateNote } from "@/features/expenses/daily-rate"
import { getExpense } from "@/features/expenses/expenses.queries"
import { CATEGORY_LABELS, OVERTIME } from "@/features/expenses/expenses.schema"
import { can, rolesFor } from "@/lib/dal/permissions"
import { requireRole } from "@/lib/dal/user"
import { formatDate, formatMoney } from "@/lib/format"
import { firstParam, oneOf } from "@/lib/search-params"

export const metadata: Metadata = { title: "Expense" }

async function ExpenseContent({ params, searchParams }: PageProps<"/expenses/[id]">) {
  const user = await requireRole(rolesFor("expenses.view"))
  const id = z.uuid().safeParse((await params).id)
  if (!id.success) notFound()
  const expense = await getExpense(id.data)
  if (!expense) notFound()

  const sp = await searchParams
  const tab = oneOf(sp.tab, ["history"] as const)
  // Opened from a repair order's Expenses section (?from=<repair order id>): the way back, and where a delete goes, is that order.
  const from = firstParam(sp.from)
  const cameFromOrder = Boolean(from && expense.repairOrderId && from === expense.repairOrderId && expense.roNo)
  const fromQuery = cameFromOrder ? `?from=${from}` : ""
  const backHref = cameFromOrder ? `/repair-orders/${from}` : "/expenses"
  const base = `/expenses/${expense.id}`
  const pending = expense.status === "pending"
  const name = CATEGORY_LABELS[expense.category]
  // An overtime expense is changed only by those who may enter overtime (its amount comes from pay).
  const canEdit = pending && expense.category !== "daily_rate" && can(user.role, "expenses.edit") && (expense.category !== "overtime" || can(user.role, "expenses.overtime"))
  const isDaily = expense.category === "daily_rate"
  const canDelete = pending && !isDaily && can(user.role, "expenses.edit")
  const daily = expense.dailyRate

  return (
    <>
      <PageBreadcrumb
        items={cameFromOrder
          ? [{ label: "Repair orders", href: "/repair-orders" }, { label: expense.roNo ?? "Repair order", href: backHref }, { label: name }]
          : [{ label: "Expenses", href: "/expenses" }, { label: name }]}
      />
      <PageHeader
        title={`${name} · ${formatMoney(expense.amount)}`}
        description={
          <>
            {formatDate(expense.expenseDate)} ·{" "}
            {expense.roNo && expense.repairOrderId ? (
              <>
                Repair order{" "}
                <Link href={`/repair-orders/${expense.repairOrderId}`} className="font-medium text-primary underline underline-offset-4 hover:text-primary/80">{expense.roNo}</Link>
              </>
            ) : "Shop overhead"}
          </>
        }
        actions={
          <>
            {canEdit ? (
              <Button asChild variant="outline">
                <Link href={`${base}/edit${fromQuery}`}><Pencil /> Edit</Link>
              </Button>
            ) : null}
            <ExpenseStatusMenu
              id={expense.id} status={expense.status}
              canComplete={can(user.role, "expenses.complete")} canCancel={can(user.role, "expenses.cancel")}
              canDelete={canDelete} awaitingPayment={expense.awaitingPayment}
              completeHint={daily ? `${expense.mechanicName}, ${formatMoney(expense.amount)}. ${dailyRateNote(daily)}. ${daily.overhead ? "Complete it once the day's schedule is final: an order added later gets only what is left." : "The hours cannot be changed after this."}` : undefined} deleteNext={cameFromOrder ? backHref : undefined}
              canReopen={expense.roStatus !== "completed" && expense.roStatus !== "cancelled"}
            />
          </>
        }
      />
      <div className="flex flex-wrap items-center gap-2">
        <StatusBadge status={expense.status} />
      </div>
      <RecordTabs
        tabs={[
          { label: "Details", href: `${base}${fromQuery}`, active: tab !== "history" },
          { label: "History", href: `${base}?tab=history${cameFromOrder ? `&from=${from}` : ""}`, active: tab === "history" },
        ]}
      />
      {tab === "history" ? (
        <Suspense fallback={<PageSkeleton />}>
          <RecordHistory tableName="expenses" recordId={expense.id} childLabels={{ expense_attachments: "File", expense_daily_rate: "Daily rate" }} />
        </Suspense>
      ) : (
        <div className="space-y-6">
          <SectionCard title="Expense" icon={Receipt}>
            <dl className="grid gap-4 sm:grid-cols-2">
              <Detail label="Category">{name}</Detail>
              <Detail label="Amount">{formatMoney(expense.amount)}</Detail>
              <Detail label="Date">{formatDate(expense.expenseDate)}</Detail>
              <Detail label="Repair order">
                {expense.roNo && expense.repairOrderId ? (
                  <>
                    <Link href={`/repair-orders/${expense.repairOrderId}`} className="font-mono text-xs underline-offset-4 hover:underline">{expense.roNo}</Link>
                    {expense.customerName ? ` · ${expense.customerName}` : ""}
                  </>
                ) : "Shop overhead"}
              </Detail>
              {expense.mechanicName ? <Detail label="Mechanic">{expense.mechanicName}</Detail> : null}
              {expense.overtime ? (
                <Detail label={
                  <>
                    Overtime
                    <HelpInfo label="How overtime is worked out">
                      <p className="font-semibold">Daily rate ÷ {OVERTIME.hoursPerDay} × hours × {OVERTIME.premium}</p>
                      <p><b>Daily rate:</b> the mechanic&apos;s pay for one day, as it was when this was saved.</p>
                      <p><b>÷ {OVERTIME.hoursPerDay}:</b> the hours in a work day, which gives the pay for one hour.</p>
                      <p><b>× {OVERTIME.premium}:</b> overtime is paid at the hourly pay plus 25%.</p>
                    </HelpInfo>
                  </>
                }>
                  {expense.overtime.hours} h × {formatMoney(expense.overtime.dailyRate)} a day ÷ {OVERTIME.hoursPerDay} × {OVERTIME.premium}
                </Detail>
              ) : null}
              <Detail label="Description">{expense.description}</Detail>
              <Detail label="Created"><CreatedAt value={expense.createdAt} /></Detail>
              <Detail label="Entered by">{expense.enteredBy}</Detail>
            </dl>
          </SectionCard>

          {daily ? (
            <SectionCard
              title="Daily rate"
              icon={CalendarClock}
              actions={pending && !daily.overhead ? <Button asChild variant="secondary"><Link href={`${base}?hours=1${cameFromOrder ? `&from=${from}` : ""}`} scroll={false}><Pencil /> Change hours</Link></Button> : null}
            >
              <p className="text-sm">{expense.mechanicName}, {formatDate(expense.expenseDate)}: {dailyRateNote(daily)}</p>
              <dl className="max-w-sm space-y-2 text-sm">
                {daily.shares.map((s) => (
                  <div key={s.id} className="flex items-center justify-between gap-4">
                    <dt>
                      {s.id === expense.id ? <span className="font-medium">{s.roNo} (this one)</span> : <Link href={`/expenses/${s.id}`} className="underline underline-offset-4">{s.roNo}</Link>}
                      <span className="text-muted-foreground">{s.hours ? ` · ${s.hours} h` : ""}{s.done ? " · completed" : ""}</span>
                    </dt>
                    <dd className="tabular-nums">{formatMoney(s.amount)}</dd>
                  </div>
                ))}
                <div className="flex items-center justify-between gap-4 border-t pt-2 font-semibold">
                  <dt>Total for the day</dt>
                  <dd className="tabular-nums">{formatMoney(daily.shares.reduce((sum, s) => sum + s.amount, 0))}</dd>
                </div>
              </dl>
            </SectionCard>
          ) : null}

          {expense.status === "completed" || expense.summaryNote ? (
            <SectionCard title="Report summary" icon={ClipboardCheck}>
              {expense.status === "completed" ? (
                <SummaryNoteEditor id={expense.id} note={expense.summaryNote} canEdit={can(user.role, "expenses.complete")} />
              ) : expense.status === "cancelled" ? (
                <p className="text-sm text-muted-foreground">The expense was cancelled, so there is no summary.</p>
              ) : (
                <p className="text-sm text-muted-foreground">The summary appears here once the expense is completed.</p>
              )}
            </SectionCard>
          ) : null}

          <SectionCard title={`Receipts and files (${expense.attachments.length})`} icon={Paperclip}>
            <ExpenseAttachments
              expenseId={expense.id} rows={expense.attachments}
              canAdd={pending && can(user.role, "expenseAttachments.add")}
              canRemove={pending && can(user.role, "expenseAttachments.remove")}
            />
          </SectionCard>
        </div>
      )}
      {daily && !daily.overhead && pending && can(user.role, "expenses.complete") ? (
        <UrlDialog open={firstParam(sp.hours) === "1"} title="Change hours" closeHref={`${base}${fromQuery}`}>
          <DailyRateHoursForm expenseId={expense.id} hours={daily.hours} rate={daily.rate} shares={daily.shares} cancelHref={`${base}${fromQuery}`} />
        </UrlDialog>
      ) : null}
    </>
  )
}

export default function ExpensePage(props: PageProps<"/expenses/[id]">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <ExpenseContent {...props} />
    </Suspense>
  )
}
