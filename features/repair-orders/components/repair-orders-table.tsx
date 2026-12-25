"use client"

import Link from "next/link"
import { ClipboardCheck } from "lucide-react"
import { CreatedAt } from "@/components/layout/created-at"
import { type DataColumn, DataTableList, type ServerPaging } from "@/components/layout/data-table"
import { IconTooltip } from "@/components/layout/icon-tooltip"
import { StatusBadge } from "@/components/layout/status-badge"
import { ViewDetailsButton } from "@/components/layout/view-details-button"
import { Button } from "@/components/ui/button"
import type { RepairOrderRow } from "@/features/repair-orders/repair-orders.queries"
import { formatDate, formatMoney } from "@/lib/format"
import { listParamsHref } from "@/lib/search-params"

const expensesLabel = (n: number) => `${n} ${n === 1 ? "expense" : "expenses"} pending`

/**
 * The Repair orders list. The number and the "View details" icon open the order's details page. `showReport` (back office only) adds an icon to the
 * Action column that, on a completed order, opens the mechanics' report window (?report=<order id>). The server pages it: `rows` is one page.
 */
export function RepairOrdersTable({ rows, showReport, paging }: { rows: RepairOrderRow[]; showReport: boolean; paging: ServerPaging }) {
  // The report window opens over the list where it is (same search, card and page), and closes back to it.
  const listHref = listParamsHref("/repair-orders", paging)
  const columns: DataColumn<RepairOrderRow>[] = [
    {
      id: "transactionNo", title: "Transaction No.", value: (r) => r.transactionNo, hideable: false,
      cell: (r) => <Link href={`/repair-orders/${r.id}`} className="font-mono text-xs underline-offset-4 hover:underline">{r.transactionNo}</Link>,
    },
    {
      id: "roNo", title: "RO No.", value: (r) => r.roNo, cell: (r) => <span className="font-mono text-xs">{r.roNo}</span>,
    },
    { id: "date", title: "Service date", value: (r) => r.roDate, cell: (r) => formatDate(r.roDate), className: "hidden md:table-cell" },
    {
      id: "customer", title: "Customer", value: (r) => r.customerName,
      cell: (r) => (
        <>
          <div className="font-medium">{r.customerName}</div>
          {/* A unit without a plate is already called by its chassis number: do not show it twice. */}
          {r.vehicleLabel && r.vehicleLabel !== r.chassisNo ? <div className="font-mono text-xs text-muted-foreground">{r.vehicleLabel}</div> : null}
          {r.chassisNo ? <div className="text-xs text-muted-foreground">Chassis <span className="font-mono">{r.chassisNo}</span></div> : null}
        </>
      ),
    },
    {
      id: "status", title: "Status", value: (r) => r.status,
      cell: (r) => (
        <div className="flex flex-wrap items-center gap-1">
          <StatusBadge status={r.status} />
          {r.isWarranty ? <StatusBadge status="warranty" /> : null}
          {r.pendingExpenses > 0 && r.status !== "cancelled" ? <StatusBadge status="expenses-pending" label={expensesLabel(r.pendingExpenses)} /> : null}
        </div>
      ),
    },
    { id: "created", title: "Created", value: (r) => r.createdAt, cell: (r) => <CreatedAt value={r.createdAt} />, className: "hidden lg:table-cell" },
    { id: "payment", title: "Payment", value: (r) => r.paymentStatus, cell: (r) => <StatusBadge status={r.paymentStatus} />, className: "hidden md:table-cell" },
    { id: "total", title: "Total", value: (r) => r.totalQuotation, cell: (r) => formatMoney(r.totalQuotation), numeric: true, className: "hidden md:table-cell" },
    {
      title: "Action", value: () => "", sortable: false, hideable: false, className: "text-right",
      cell: (r) => (
        <div className="flex items-center justify-end gap-1">
          <ViewDetailsButton href={`/repair-orders/${r.id}`} name={r.roNo} />
          {showReport && r.status === "completed" ? (
            <IconTooltip label="Mechanics' report">
              <Button asChild variant="ghost" size="icon-sm" aria-label={`Mechanics' report for ${r.roNo}`}>
                <Link href={`${listHref}${listHref.includes("?") ? "&" : "?"}report=${r.id}`} scroll={false}><ClipboardCheck /></Link>
              </Button>
            </IconTooltip>
          ) : null}
        </div>
      ),
    },
  ]
  return (
    <DataTableList
      rows={rows} columns={columns} noun="repair orders" searchHint="RO or transaction no., customer, plate, chassis or status"
      cards={{ of: (r) => r.status, options: [{ value: "pending", label: "Pending" }, { value: "completed", label: "Completed" }, { value: "cancelled", label: "Cancelled" }] }} server={paging}
    />
  )
}
