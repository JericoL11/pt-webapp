import Link from "next/link"
import { Plus, ReceiptText } from "lucide-react"
import { SectionCard } from "@/components/layout/section-card"
import { StatusBadge } from "@/components/layout/status-badge"
import { Button } from "@/components/ui/button"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { listExpensesForRepairOrder } from "@/features/expenses/expenses.queries"
import { CATEGORY_LABELS } from "@/features/expenses/expenses.schema"
import { formatDate, formatMoney } from "@/lib/format"

/**
 * The expenses of one repair order, with the profit. Back office only: expenses and profit are costs, so the page does not
 * render this for Staff. Only completed expenses count toward profit.
 */
export async function RepairOrderExpenses({ repairOrderId, canAdd }: { repairOrderId: string; canAdd: boolean }) {
  const { rows, completedTotal, profit } = await listExpensesForRepairOrder(repairOrderId)

  return (
    <SectionCard
      title={`Expenses (${rows.length})`}
      icon={ReceiptText}
      actions={
        canAdd ? (
          <Button asChild variant="secondary">
            <Link href={`/expenses/new?repairOrder=${repairOrderId}`}><Plus /> Add expense</Link>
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
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((e) => (
                <TableRow key={e.id}>
                  <TableCell>
                    <Link href={`/expenses/${e.id}`} className="font-medium underline-offset-4 hover:underline">{CATEGORY_LABELS[e.category]}</Link>
                    <div className="text-xs text-muted-foreground">{formatDate(e.expenseDate)}{e.description ? ` · ${e.description}` : ""}</div>
                  </TableCell>
                  <TableCell><StatusBadge status={e.status} /></TableCell>
                  <TableCell className="text-right tabular-nums">{formatMoney(e.amount)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
      <dl className="max-w-sm space-y-2 text-sm">
        <div className="flex items-center justify-between gap-4">
          <dt className="text-muted-foreground">Completed expenses</dt>
          <dd className="tabular-nums">{formatMoney(completedTotal)}</dd>
        </div>
        <div className="flex items-center justify-between gap-4 border-t pt-2 font-semibold">
          <dt>Profit</dt>
          <dd className="tabular-nums">{profit === null ? "—" : formatMoney(profit)}</dd>
        </div>
        <p className="text-xs text-muted-foreground">Profit is the total quotation, minus mechanic overtime, minus completed expenses.</p>
      </dl>
    </SectionCard>
  )
}
