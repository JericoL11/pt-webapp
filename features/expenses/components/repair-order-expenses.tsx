import Link from "next/link"
import { Plus, ReceiptText } from "lucide-react"
import { SectionCard } from "@/components/layout/section-card"
import { StatusBadge } from "@/components/layout/status-badge"
import { ViewDetailsButton } from "@/components/layout/view-details-button"
import { Button } from "@/components/ui/button"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { ExpenseReportButton } from "@/features/expenses/components/expense-report-button"
import { ExpenseStatusMenu } from "@/features/expenses/components/expense-status-buttons"
import { listExpensesForRepairOrder } from "@/features/expenses/expenses.queries"
import { dailyRateNote } from "@/features/expenses/daily-rate"
import { CATEGORY_LABELS } from "@/features/expenses/expenses.schema"
import { formatDate, formatMoney } from "@/lib/format"

/**
 * The expenses of one repair order, with the profit. Back office only: expenses and profit are costs, so the page does not
 * render this for Staff. Only completed expenses count toward profit.
 */
export async function RepairOrderExpenses({ repairOrderId, addHref, canComplete, canCancel, canDelete, orderOpen, awaitingPayment }: { repairOrderId: string; /** The order still has a balance, so no expense can be completed yet. */ awaitingPayment: boolean; /** False once the order is completed or cancelled: its expenses are final and cannot be reopened. */ orderOpen: boolean; /** What the person may do from a row's Action menu (back office; the database checks again). */ canComplete: boolean; canCancel: boolean; canDelete: boolean; /** Where "Add expense" goes (the repair order's own address with `?expense=new`, which opens a window), or null when the person may not add. */ addHref: string | null }) {
  const { rows, completedTotal, overtimeTotal, profit, pending } = await listExpensesForRepairOrder(repairOrderId)

  return (
    <SectionCard
      title={`Expenses (${rows.length})`}
      icon={ReceiptText}
      actions={
        addHref ? (
          <Button asChild variant="secondary">
            <Link href={addHref} scroll={false}><Plus /> Add expense</Link>
          </Button>
        ) : null
      }
    >
      {rows.length === 0 ? (
        <p className="rounded-md border border-dashed p-6 text-center text-sm text-muted-foreground">No expenses on this repair order yet.</p>
      ) : (
        <div className="overflow-hidden rounded-md border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Expense</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Amount</TableHead>
                <TableHead className="w-32 text-right">Action</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((e) => (
                <TableRow key={e.id}>
                  <TableCell>
                    <Link href={`/expenses/${e.id}?from=${repairOrderId}`} className="font-medium underline-offset-4 hover:underline">{CATEGORY_LABELS[e.category]}{e.mechanicName ? ` · ${e.mechanicName}` : ""}</Link>
                    <div className="text-xs text-muted-foreground">{formatDate(e.expenseDate)}{e.description ? ` · ${e.description}` : ""}</div>
                    {e.daily ? <div className="text-xs text-muted-foreground">{dailyRateNote(e.daily)}</div> : null}
                  </TableCell>
                  <TableCell><StatusBadge status={e.status} /></TableCell>
                  <TableCell className="text-right tabular-nums">{formatMoney(e.amount)}</TableCell>
                  <TableCell className="text-right">
                    <div className="flex items-center justify-end gap-1">
                      <ViewDetailsButton href={`/expenses/${e.id}?from=${repairOrderId}`} name={`${CATEGORY_LABELS[e.category]}${e.mechanicName ? ` (${e.mechanicName})` : ""} expense`} />
                      <ExpenseReportButton id={e.id} status={e.status} title={CATEGORY_LABELS[e.category]} date={formatDate(e.expenseDate)} note={e.summaryNote} canEdit={canComplete} />
                      <ExpenseStatusMenu id={e.id} status={e.status} canComplete={canComplete} canCancel={canCancel} canReopen={orderOpen} canDelete={canDelete && !e.daily} completeHint={e.daily ? `${e.mechanicName}, ${formatMoney(e.amount)}. ${dailyRateNote(e.daily)}. The hours cannot be changed after this.` : undefined} awaitingPayment={awaitingPayment} deleteNext={`/repair-orders/${repairOrderId}`} compact />
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
      <dl className="max-w-sm space-y-2 text-sm">
        <div className="flex items-center justify-between gap-4">
          <dt className="text-muted-foreground">Pending expenses</dt>
          <dd className="tabular-nums">{formatMoney(pending.total)}</dd>
        </div>
        <div className="flex items-center justify-between gap-4">
          <dt className="text-muted-foreground">Completed expenses</dt>
          <dd className="tabular-nums">{formatMoney(completedTotal)}</dd>
        </div>
        <div className="flex items-center justify-between gap-4">
          <dt className="text-muted-foreground">Mechanic overtime (cost)</dt>
          <dd className="tabular-nums">{formatMoney(overtimeTotal)}</dd>
        </div>
        <div className="flex items-center justify-between gap-4 border-t pt-2 font-semibold">
          <dt>{pending.count > 0 ? "Profit so far" : "Profit"}</dt>
          <dd className="tabular-nums">{profit === null ? "—" : formatMoney(profit)}</dd>
        </div>
        {pending.count > 0 ? (
          <p role="status" className="text-sm font-medium text-foreground">
            This order cannot be completed until its {pending.count} pending {pending.count === 1 ? "expense" : "expenses"} ({formatMoney(pending.total)}) {pending.count === 1 ? "is" : "are"} completed or cancelled. Profit leaves {pending.count === 1 ? "it" : "them"} out until then.
          </p>
        ) : null}
        <p className="text-xs text-muted-foreground">Profit is the total quotation, minus completed expenses and mechanic overtime. Overtime counts once its expense is completed.</p>
      </dl>
    </SectionCard>
  )
}
