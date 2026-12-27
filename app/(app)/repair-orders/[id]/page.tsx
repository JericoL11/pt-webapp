import type { Metadata } from "next"
import Link from "next/link"
import { notFound } from "next/navigation"
import { Suspense } from "react"
import { Banknote, ClipboardList, HandCoins, Pencil, Percent, Plus } from "lucide-react"
import { z } from "zod"
import { CreatedAt } from "@/components/layout/created-at"
import { PageBreadcrumb } from "@/components/layout/page-breadcrumb"
import { PageHeader } from "@/components/layout/page-header"
import { PageSkeleton } from "@/components/layout/page-skeleton"
import { RecordTabs } from "@/components/layout/record-tabs"
import { SectionCard } from "@/components/layout/section-card"
import { StatusBadge } from "@/components/layout/status-badge"
import { UrlDialog } from "@/components/layout/url-dialog"
import { Button } from "@/components/ui/button"
import { RecordHistory } from "@/features/audit/record-history"
import { ExpenseForm } from "@/features/expenses/components/expense-form"
import { RepairOrderExpenses } from "@/features/expenses/components/repair-order-expenses"
import { getFormOptions as getExpenseFormOptions, getPendingExpenses } from "@/features/expenses/expenses.queries"
import { RepairOrderTasks } from "@/features/scheduler/components/repair-order-tasks"
import { TaskForm } from "@/features/scheduler/components/task-form"
import { countPendingTasks, getFormOptions as getTaskFormOptions } from "@/features/scheduler/scheduler.queries"
import { DiscountForm } from "@/features/repair-orders/components/discount-form"
import { LaborForm } from "@/features/repair-orders/components/labor-form"
import { LaborTable } from "@/features/repair-orders/components/labor-table"
import { PaymentForm } from "@/features/repair-orders/components/payment-form"
import { PaymentsTable } from "@/features/repair-orders/components/payments-table"
import { VatSwitch } from "@/features/repair-orders/components/vat-switch"
import { VAT_PERCENT, vatShares } from "@/features/repair-orders/repair-orders.schema"
import { StatusButtons } from "@/features/repair-orders/components/status-buttons"
import { getRepairOrder } from "@/features/repair-orders/repair-orders.queries"
import { can, rolesFor } from "@/lib/dal/permissions"
import { requireRole } from "@/lib/dal/user"
import { todayInManila } from "@/lib/dates"
import { formatDate, formatMoney } from "@/lib/format"
import { firstParam, oneOf } from "@/lib/search-params"

export const metadata: Metadata = { title: "Repair order" }

function Detail({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <dt className="text-sm font-semibold text-primary">{label}</dt>
      <dd className="text-sm whitespace-pre-line">{children || "—"}</dd>
    </div>
  )
}

function MoneyRow({ label, value, strong, hint }: { label: string; value: number | null; strong?: boolean; hint?: string }) {
  return (
    <div className={`flex items-center justify-between gap-4 text-sm ${strong ? "border-t pt-2 font-semibold" : ""}`}>
      <dt className={strong ? "" : "text-muted-foreground"}>{label}{hint ? <span className="block text-xs">{hint}</span> : null}</dt>
      <dd className="tabular-nums">{formatMoney(value)}</dd>
    </div>
  )
}

async function RepairOrderContent({ params, searchParams }: PageProps<"/repair-orders/[id]">) {
  const user = await requireRole(rolesFor("repairOrders.view"))
  const id = z.uuid().safeParse((await params).id)
  if (!id.success) notFound()
  const order = await getRepairOrder(id.data)
  if (!order) notFound()

  const sp = await searchParams
  const tab = oneOf(sp.tab, ["history"] as const)
  const base = `/repair-orders/${order.id}`
  const pending = order.status === "pending"
  const canEdit = pending && can(user.role, "repairOrders.edit")
  const canDelete = pending && can(user.role, "repairOrders.delete")
  const canPay = order.status !== "cancelled" && order.balance > 0 && can(user.role, "payments.edit")
  const paymentOpen = canPay && tab !== "history" && firstParam(sp.payment) === "new"
  const canAddExpense = pending && can(user.role, "repairOrders.costs") && can(user.role, "expenses.create")
  const expenseOpen = canAddExpense && tab !== "history" && firstParam(sp.expense) === "new"
  const canAddTask = order.status === "pending" && can(user.role, "scheduler.assign")
  const taskOpen = canAddTask && tab !== "history" && firstParam(sp.task) === "new"
  const canAddLabor = pending && can(user.role, "repairOrders.edit")
  const laborOpen = canAddLabor && tab !== "history" && firstParam(sp.labor) === "new"
  const canDiscount = pending && can(user.role, "repairOrders.discount")
  const discountOpen = canDiscount && tab !== "history" && firstParam(sp.discount) === "1"
  const subtotal = Math.round((order.partsCharge + order.laborCharge + order.mobilization + order.miscellaneous) * 100) / 100
  // With VAT on, the spare parts and labor totals include their share of it.
  const shares = vatShares(order.charges, order.vatEnabled ? order.vatAmount : 0)
  const vatOfType = (type: "parts" | "labor") => order.charges.filter((c) => c.type === type).reduce((sum, c) => sum + (shares.get(c.id) ?? 0), 0)
  const partsVat = vatOfType("parts")
  const laborVat = vatOfType("labor")
  const vatHint = (vat: number) => (order.vatEnabled ? `Includes ${VAT_PERCENT}% VAT of ${formatMoney(vat)}` : undefined)
  // An order's expenses are completed only once it is fully paid (a cancelled order will never be).
  const awaitingPayment = order.status !== "cancelled" && order.balance > 0
  const today = paymentOpen || expenseOpen || taskOpen ? await todayInManila() : ""
  const expenseOptions = expenseOpen ? await getExpenseFormOptions() : null
  const taskOptions = taskOpen ? await getTaskFormOptions(order.id) : null
  // Back office only (expenses are costs): lets the Complete window warn about expenses that are not completed yet.
  const pendingExpenses = pending && can(user.role, "repairOrders.costs") ? await getPendingExpenses(order.id) : undefined
  const pendingTasks = pending && can(user.role, "scheduler.assign") ? await countPendingTasks(order.id) : undefined

  return (
    <>
      <PageBreadcrumb items={[{ label: "Repair orders", href: "/repair-orders" }, { label: order.roNo }]} />
      <PageHeader
        title={order.roNo}
        description={`Repair order for ${order.customerName} · Transaction ${order.transactionNo}`}
        actions={
          <>
            {canEdit ? (
              <Button asChild variant="outline">
                <Link href={`${base}/edit`}><Pencil /> Edit</Link>
              </Button>
            ) : null}
            <StatusButtons
              id={order.id} roNo={order.roNo} status={order.status}
              balance={order.totalQuotation > 0 ? order.balance : 0} pendingExpenses={pendingExpenses} pendingTasks={pendingTasks}
              canComplete={can(user.role, "repairOrders.complete")} canCancel={can(user.role, "repairOrders.cancel")} canDelete={canDelete}
            />
          </>
        }
      />
      <div className="flex flex-wrap items-center gap-2">
        <StatusBadge status={order.status} />
        <StatusBadge status={order.paymentStatus} />
        {order.isWarranty ? <StatusBadge status="warranty" /> : null}
      </div>
      <RecordTabs
        tabs={[
          { label: "Details", href: base, active: tab !== "history" },
          { label: "History", href: `${base}?tab=history`, active: tab === "history" },
        ]}
      />
      {tab === "history" ? (
        <Suspense fallback={<PageSkeleton />}>
          <RecordHistory tableName="repair_orders" recordId={order.id} childLabels={{ payments: "Payment", repair_order_labor: "Charge", repair_order_mechanics: "Mechanic" }} />
        </Suspense>
      ) : (
        <div className="space-y-6">
          <SectionCard title="Job" icon={ClipboardList}>
            <dl className="grid gap-4 sm:grid-cols-2">
              <Detail label="Customer">
                <Link href={`/customers/${order.customerId}`} className="underline-offset-4 hover:underline">{order.customerName}</Link>
              </Detail>
              <Detail label="Vehicle">
                {order.vehicleLabel ? <><span className="font-mono text-xs">{order.vehicleLabel}</span>{order.vehicleDetail ? ` · ${order.vehicleDetail}` : ""}</> : null}
              </Detail>
              <Detail label="Chassis number">{order.chassisNo ? <span className="font-mono text-xs">{order.chassisNo}</span> : null}</Detail>
              <Detail label="RO number">{order.roNo}</Detail>
              <Detail label="Transaction number"><span className="font-mono text-xs">{order.transactionNo}</span></Detail>
              <Detail label="Service date">{formatDate(order.roDate)}</Detail>
              <Detail label="Created"><CreatedAt value={order.createdAt} /></Detail>
              <Detail label="Document number">{order.docNo}</Detail>
              <Detail label="Reported problem">{order.reportedProblem}</Detail>
              <Detail label="Scope of repair">{order.scopeOfRepair}</Detail>
              <Detail label="Remarks">{order.remarks}</Detail>
            </dl>
          </SectionCard>

          <SectionCard
            title="Charges"
            icon={Banknote}
            actions={
              canAddLabor ? (
                <Button asChild variant="secondary">
                  <Link href={`${base}?labor=new`} scroll={false}><Plus /> Add charges</Link>
                </Button>
              ) : null
            }
          >
            <LaborTable rows={order.charges} canDelete={canAddLabor} vat={order.vatEnabled ? order.vatAmount : null} />
            {canAddLabor ? <VatSwitch id={order.id} enabled={order.vatEnabled} /> : null}
            <dl className="max-w-sm space-y-2">
              <MoneyRow label="Spare parts" value={order.partsCharge + partsVat} hint={vatHint(partsVat)} />
              <MoneyRow label="Labor charge" value={order.laborCharge + laborVat} hint={vatHint(laborVat)} />
              <MoneyRow label="Mobilization" value={order.mobilization} />
              <MoneyRow label="Miscellaneous" value={order.miscellaneous} />
              {order.discountPercent > 0 ? <MoneyRow label={`Discount (${order.discountPercent}%)`} value={-order.discountAmount} /> : null}
              <MoneyRow label="Total quotation" value={order.totalQuotation} strong />
              <MoneyRow label="Paid" value={order.amountPaid} />
              <MoneyRow label="Balance" value={order.balance} strong />
            </dl>
          </SectionCard>

          <SectionCard
            title={`Payments (${order.payments.length})`}
            icon={HandCoins}
            actions={
              <>
                {canDiscount && subtotal > 0 ? (
                  <Button asChild variant="secondary">
                    <Link href={`${base}?discount=1`} scroll={false}><Percent /> {order.discountPercent > 0 ? "Change discount" : "Add discount"}</Link>
                  </Button>
                ) : null}
                {canPay ? (
                  <Button asChild variant="secondary">
                    <Link href={`${base}?payment=new`} scroll={false}><Plus /> Add payment</Link>
                  </Button>
                ) : null}
              </>
            }
          >
            <PaymentsTable rows={order.payments} canDelete={pending && can(user.role, "payments.delete")} />
          </SectionCard>

          {can(user.role, "repairOrders.costs") ? (
            <Suspense fallback={<PageSkeleton />}>
              <RepairOrderExpenses
                repairOrderId={order.id} awaitingPayment={awaitingPayment} addHref={canAddExpense ? `${base}?expense=new` : null}
                canComplete={can(user.role, "expenses.complete")} canCancel={can(user.role, "expenses.cancel")} canDelete={can(user.role, "expenses.edit")} orderOpen={pending}
              />
            </Suspense>
          ) : null}

          {can(user.role, "scheduler.assign") ? (
            <Suspense fallback={<PageSkeleton />}>
              <RepairOrderTasks repairOrderId={order.id} canCancel={can(user.role, "scheduler.cancel")} addHref={canAddTask ? `${base}?task=new` : null} orderPending={pending} />
            </Suspense>
          ) : null}
        </div>
      )}

      {canPay ? (
        <UrlDialog open={paymentOpen} closeHref={base} title="Add payment" description={`For ${order.roNo}. Balance ${formatMoney(order.balance)}.`}>
          {paymentOpen ? <PaymentForm repairOrderId={order.id} defaultDate={today} balance={order.balance} cancelHref={base} /> : null}
        </UrlDialog>
      ) : null}

      {canAddLabor ? (
        <UrlDialog open={laborOpen} closeHref={base} title="Add charges" description={`For ${order.roNo}. It is added to the total at once.`}>
          {laborOpen ? <LaborForm repairOrderId={order.id} cancelHref={base} /> : null}
        </UrlDialog>
      ) : null}

      {canDiscount ? (
        <UrlDialog open={discountOpen} closeHref={base} title="Discount" description={`For ${order.roNo}.`}>
          {discountOpen ? <DiscountForm repairOrderId={order.id} subtotal={subtotal} percent={order.discountPercent} vatBase={order.vatEnabled ? order.partsCharge + order.laborCharge : 0} amountPaid={order.amountPaid} cancelHref={base} /> : null}
        </UrlDialog>
      ) : null}

      {canAddExpense ? (
        <UrlDialog open={expenseOpen} closeHref={base} title="Add expense" description={`For ${order.roNo}. A Manager or Admin completes it later, and then it counts toward profit.`}>
          {expenseOpen && expenseOptions ? (
            <ExpenseForm options={expenseOptions} defaultDate={today} defaultRepairOrderId={order.id} lockRepairOrder nextHref={base} cancelHref={base} />
          ) : null}
        </UrlDialog>
      ) : null}

      {canAddTask ? (
        <UrlDialog open={taskOpen} closeHref={base} title="Add task" description={`Schedule work for ${order.roNo}.`}>
          {taskOpen && taskOptions ? (
            <TaskForm options={taskOptions} defaults={{ date: today, repairOrderId: order.id }} lockRepairOrder nextHref={base} cancelHref={base} />
          ) : null}
        </UrlDialog>
      ) : null}
    </>
  )
}

export default function RepairOrderPage(props: PageProps<"/repair-orders/[id]">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <RepairOrderContent {...props} />
    </Suspense>
  )
}
