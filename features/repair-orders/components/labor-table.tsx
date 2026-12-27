import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { DeleteLaborButton } from "@/features/repair-orders/components/delete-labor-button"
import type { RepairOrderDetails } from "@/features/repair-orders/repair-orders.queries"
import { CHARGE_TYPES } from "@/features/repair-orders/repair-orders.schema"
import { formatMoney } from "@/lib/format"

/** The charges of one repair order, a table for each type side by side. They can be removed only while the order is pending. */
export function LaborTable({ rows, canDelete }: { rows: RepairOrderDetails["charges"]; canDelete: boolean }) {
  return (
    <div className="grid items-start gap-4 md:grid-cols-2">
      {CHARGE_TYPES.map((type) => {
        const lines = rows.filter((r) => r.type === type.value)
        return (
          <div key={type.value} className="overflow-hidden rounded-md border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{type.label}</TableHead>
                  {type.value === "parts" ? <TableHead className="text-right">Qty</TableHead> : null}
                  <TableHead className="text-right">Amount</TableHead>
                  {canDelete ? <TableHead className="w-12"><span className="sr-only">Delete</span></TableHead> : null}
                </TableRow>
              </TableHeader>
              <TableBody>
                {lines.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={(type.value === "parts" ? 3 : 2) + (canDelete ? 1 : 0)} className="text-center text-muted-foreground">No {type.label.toLowerCase()} charges yet.</TableCell>
                  </TableRow>
                ) : null}
                {lines.map((l) => (
                  <TableRow key={l.id}>
                    <TableCell className="whitespace-normal">
                      {l.description}
                      {l.quantity > 1 ? <div className="text-xs text-muted-foreground">{formatMoney(l.amount / l.quantity)} each</div> : null}
                    </TableCell>
                    {type.value === "parts" ? <TableCell className="text-right tabular-nums">{l.quantity}</TableCell> : null}
                    <TableCell className="text-right tabular-nums">{formatMoney(l.amount)}</TableCell>
                    {canDelete ? <TableCell><DeleteLaborButton id={l.id} label={`${l.description}, ${formatMoney(l.amount)}`} /></TableCell> : null}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )
      })}
    </div>
  )
}
