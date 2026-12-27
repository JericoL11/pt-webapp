import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { DeleteLaborButton } from "@/features/repair-orders/components/delete-labor-button"
import type { RepairOrderDetails } from "@/features/repair-orders/repair-orders.queries"
import { CHARGE_TYPES, VAT_PERCENT, vatShares } from "@/features/repair-orders/repair-orders.schema"
import { formatMoney } from "@/lib/format"

/** The charges of one repair order, a table for each type side by side. They can be removed only while the order is pending.
 * `vat` is the order's VAT, or null when it has none: each line shows its share.
 */
export function LaborTable({ rows, canDelete, vat }: { rows: RepairOrderDetails["charges"]; canDelete: boolean; vat: number | null }) {
  const vatOfLine = vatShares(rows, vat ?? 0)

  return (
    <div className="grid items-start gap-4 lg:grid-cols-2">
      {CHARGE_TYPES.map((type) => {
        const lines = rows.filter((r) => r.type === type.value)
        return (
          <div key={type.value} className="overflow-hidden rounded-md border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{type.label}</TableHead>
                  {type.value === "parts" ? <TableHead className="text-right">Qty</TableHead> : null}
                  <TableHead className="text-right">Price</TableHead>
                  {vat === null ? null : <TableHead className="text-right">VAT ({VAT_PERCENT}%)</TableHead>}
                  <TableHead className="text-right">Total amount</TableHead>
                  {canDelete ? <TableHead className="w-12"><span className="sr-only">Delete</span></TableHead> : null}
                </TableRow>
              </TableHeader>
              <TableBody>
                {lines.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={(type.value === "parts" ? 4 : 3) + (canDelete ? 1 : 0) + (vat === null ? 0 : 1)} className="text-center text-muted-foreground">No {type.label.toLowerCase()} charges yet.</TableCell>
                  </TableRow>
                ) : null}
                {lines.map((l) => (
                  <TableRow key={l.id}>
                    <TableCell className="whitespace-normal">{l.description}</TableCell>
                    {type.value === "parts" ? <TableCell className="text-right tabular-nums">{l.quantity}</TableCell> : null}
                    <TableCell className="text-right tabular-nums">{formatMoney(l.amount / l.quantity)}</TableCell>
                    {vat === null ? null : <TableCell className="text-right tabular-nums">{formatMoney(vatOfLine.get(l.id) ?? 0)}</TableCell>}
                    <TableCell className="text-right font-medium tabular-nums">{formatMoney(l.amount + (vatOfLine.get(l.id) ?? 0))}</TableCell>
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
