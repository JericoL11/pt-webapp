import Link from "next/link"
import { ChevronRight, ClipboardCheck } from "lucide-react"
import { IconTooltip } from "@/components/layout/icon-tooltip"
import { StatusBadge } from "@/components/layout/status-badge"
import { Button } from "@/components/ui/button"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import type { RepairOrderRow } from "@/features/repair-orders/repair-orders.queries"
import { formatDate, formatMoney } from "@/lib/format"

/**
 * The Repair orders list. The number opens the order's details page. `reportHref` (back office only) adds an icon to the Action column that, on a
 * completed order, opens the mechanics' report window.
 */
export function RepairOrdersTable({ rows, reportHref }: { rows: RepairOrderRow[]; reportHref?: (id: string) => string }) {
  if (rows.length === 0) {
    return <p className="rounded-md border border-dashed p-8 text-center text-sm text-muted-foreground">No repair orders match.</p>
  }
  return (
    <div className="overflow-hidden rounded-md border">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>No.</TableHead>
            <TableHead className="hidden md:table-cell">Date</TableHead>
            <TableHead>Customer</TableHead>
            <TableHead>Status</TableHead>
            <TableHead className="hidden md:table-cell">Payment</TableHead>
            <TableHead className="hidden text-right md:table-cell">Total</TableHead>
            <TableHead className="text-right">Action</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((r) => (
            <TableRow key={r.id}>
              <TableCell>
                <Link href={`/repair-orders/${r.id}`} className="font-mono text-xs underline-offset-4 hover:underline">{r.roNo}</Link>
              </TableCell>
              <TableCell className="hidden md:table-cell">{formatDate(r.roDate)}</TableCell>
              <TableCell>
                <div className="font-medium">{r.customerName}</div>
                {r.vehicleLabel ? <div className="font-mono text-xs text-muted-foreground">{r.vehicleLabel}</div> : null}
              </TableCell>
              <TableCell>
                <div className="flex flex-wrap items-center gap-1">
                  <StatusBadge status={r.status} />
                  {r.isWarranty ? <StatusBadge status="warranty" /> : null}
                  {r.pendingExpenses > 0 && r.status !== "cancelled" ? (
                    <StatusBadge status="expenses-pending" label={`${r.pendingExpenses} ${r.pendingExpenses === 1 ? "expense" : "expenses"} pending`} />
                  ) : null}
                </div>
              </TableCell>
              <TableCell className="hidden md:table-cell"><StatusBadge status={r.paymentStatus} /></TableCell>
              <TableCell className="hidden text-right tabular-nums md:table-cell">{formatMoney(r.totalQuotation)}</TableCell>
              <TableCell>
                <div className="flex items-center justify-end gap-1">
                  {reportHref && r.status === "completed" ? (
                    <IconTooltip label="Mechanics' report">
                      <Button asChild variant="ghost" size="icon-sm" aria-label={`Mechanics' report for ${r.roNo}`}>
                        <Link href={reportHref(r.id)} scroll={false}><ClipboardCheck /></Link>
                      </Button>
                    </IconTooltip>
                  ) : null}
                  <IconTooltip label="Open">
                    <Button asChild variant="ghost" size="icon-sm" aria-label={`Open ${r.roNo}`}>
                      <Link href={`/repair-orders/${r.id}`}><ChevronRight /></Link>
                    </Button>
                  </IconTooltip>
                </div>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  )
}
