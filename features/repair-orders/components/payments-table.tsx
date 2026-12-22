import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { DeletePaymentButton } from "@/features/repair-orders/components/delete-payment-button"
import type { PaymentRow } from "@/features/repair-orders/repair-orders.queries"
import { formatDate, formatMoney } from "@/lib/format"

/** The payments of one repair order. Only roles that may delete see the delete button. */
export function PaymentsTable({ rows, canDelete }: { rows: PaymentRow[]; canDelete: boolean }) {
  if (rows.length === 0) {
    return <p className="rounded-md border border-dashed p-6 text-center text-sm text-muted-foreground">No payments yet.</p>
  }
  return (
    <div className="overflow-hidden rounded-md border">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Date</TableHead>
            <TableHead className="text-right">Amount</TableHead>
            <TableHead className="hidden sm:table-cell">Reference</TableHead>
            {canDelete ? <TableHead className="w-12"><span className="sr-only">Delete</span></TableHead> : null}
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((p) => (
            <TableRow key={p.id}>
              <TableCell>
                <div>{formatDate(p.paidOn)}</div>
                {p.notes ? <div className="text-xs text-muted-foreground">{p.notes}</div> : null}
              </TableCell>
              <TableCell className="text-right tabular-nums">{formatMoney(p.amount)}</TableCell>
              <TableCell className="hidden font-mono text-xs sm:table-cell">{p.reference ?? "—"}</TableCell>
              {canDelete ? (
                <TableCell><DeletePaymentButton id={p.id} label={`${formatMoney(p.amount)} on ${formatDate(p.paidOn)}`} /></TableCell>
              ) : null}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  )
}
