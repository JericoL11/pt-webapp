import Link from "next/link"
import { ChevronRight } from "lucide-react"
import { IconTooltip } from "@/components/layout/icon-tooltip"
import { StatusBadge } from "@/components/layout/status-badge"
import { Button } from "@/components/ui/button"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { CATEGORY_LABELS } from "@/features/expenses/expenses.schema"
import type { ExpenseRow } from "@/features/expenses/expenses.queries"
import { formatDate, formatMoney } from "@/lib/format"

/** The Expenses list. The category opens the expense. `showEnteredBy` is for back office; Staff see only their own rows. */
export function ExpensesTable({ rows, showEnteredBy }: { rows: ExpenseRow[]; showEnteredBy: boolean }) {
  if (rows.length === 0) {
    return <p className="rounded-md border border-dashed p-8 text-center text-sm text-muted-foreground">No expenses match.</p>
  }
  return (
    <div className="overflow-hidden rounded-md border">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead className="hidden md:table-cell">Date</TableHead>
            <TableHead>Expense</TableHead>
            <TableHead className="hidden md:table-cell">Repair order</TableHead>
            {showEnteredBy ? <TableHead className="hidden lg:table-cell">Entered by</TableHead> : null}
            <TableHead>Status</TableHead>
            <TableHead className="text-right">Amount</TableHead>
            <TableHead className="w-12"><span className="sr-only">Open</span></TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((r) => (
            <TableRow key={r.id}>
              <TableCell className="hidden md:table-cell">{formatDate(r.expenseDate)}</TableCell>
              <TableCell>
                <Link href={`/expenses/${r.id}`} className="font-medium underline-offset-4 hover:underline">{CATEGORY_LABELS[r.category]}</Link>
                {r.description ? <div className="text-xs text-muted-foreground">{r.description}</div> : null}
                <div className="text-xs text-muted-foreground md:hidden">{formatDate(r.expenseDate)}{r.roNo ? ` · ${r.roNo}` : " · Overhead"}</div>
              </TableCell>
              <TableCell className="hidden font-mono text-xs md:table-cell">
                {r.roNo && r.repairOrderId ? (
                  <Link href={`/repair-orders/${r.repairOrderId}`} className="font-medium text-primary underline underline-offset-4 hover:text-primary/80">{r.roNo}</Link>
                ) : <span className="font-sans text-muted-foreground">Overhead</span>}
              </TableCell>
              {showEnteredBy ? <TableCell className="hidden lg:table-cell">{r.enteredBy ?? "—"}</TableCell> : null}
              <TableCell><StatusBadge status={r.status} /></TableCell>
              <TableCell className="text-right tabular-nums">{formatMoney(r.amount)}</TableCell>
              <TableCell>
                <IconTooltip label="Open">
                  <Button asChild variant="ghost" size="icon-sm" aria-label={`Open ${CATEGORY_LABELS[r.category]} expense`}>
                    <Link href={`/expenses/${r.id}`}><ChevronRight /></Link>
                  </Button>
                </IconTooltip>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  )
}
