import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { DeleteLaborButton } from "@/features/repair-orders/components/delete-labor-button"
import type { RepairOrderDetails } from "@/features/repair-orders/repair-orders.queries"
import { formatMoney } from "@/lib/format"

/** The labor charges of one repair order. They can be removed only while the order is pending. */
export function LaborTable({ rows, canDelete }: { rows: RepairOrderDetails["labor"]; canDelete: boolean }) {
  if (rows.length === 0) {
    return <p className="rounded-md border border-dashed p-6 text-center text-sm text-muted-foreground">No labor charges yet.</p>
  }
  return (
    <div className="overflow-hidden rounded-md border">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Labor charge</TableHead>
            <TableHead className="text-right">Amount</TableHead>
            {canDelete ? <TableHead className="w-12"><span className="sr-only">Delete</span></TableHead> : null}
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((l) => (
            <TableRow key={l.id}>
              <TableCell className="whitespace-normal">{l.description}</TableCell>
              <TableCell className="text-right tabular-nums">{formatMoney(l.amount)}</TableCell>
              {canDelete ? <TableCell><DeleteLaborButton id={l.id} label={`${l.description}, ${formatMoney(l.amount)}`} /></TableCell> : null}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  )
}
