"use client"

import Link from "next/link"
import { CreatedAt } from "@/components/layout/created-at"
import { type DataColumn, DataTableList, type ServerPaging } from "@/components/layout/data-table"
import { StatusBadge } from "@/components/layout/status-badge"
import { ViewDetailsButton } from "@/components/layout/view-details-button"
import { CATEGORY_LABELS } from "@/features/expenses/expenses.schema"
import type { ExpenseRow } from "@/features/expenses/expenses.queries"
import { formatDate, formatMoney } from "@/lib/format"

/**
 * The Expenses list. The category and the "View details" icon open the expense. `showEnteredBy` is for back office; Staff see only their own
 * rows. The server pages it: `rows` is one page.
 */
export function ExpensesTable({ rows, showEnteredBy, paging }: { rows: ExpenseRow[]; showEnteredBy: boolean; paging: ServerPaging }) {
  const columns: DataColumn<ExpenseRow>[] = [
    { id: "date", title: "Date", value: (r) => r.expenseDate, cell: (r) => formatDate(r.expenseDate), className: "hidden md:table-cell" },
    {
      id: "expense", title: "Expense", value: (r) => CATEGORY_LABELS[r.category], search: (r) => r.mechanicName ?? "", hideable: false,
      cell: (r) => (
        <>
          <Link href={`/expenses/${r.id}`} className="font-medium underline-offset-4 hover:underline">{CATEGORY_LABELS[r.category]}{r.mechanicName ? ` · ${r.mechanicName}` : ""}</Link>
          {r.description ? <div className="text-xs text-muted-foreground">{r.description}</div> : null}
          <div className="text-xs text-muted-foreground md:hidden">{formatDate(r.expenseDate)}{r.roNo ? ` · ${r.roNo}` : " · Overhead"}</div>
        </>
      ),
    },
    {
      id: "repairOrder", title: "Repair order", value: (r) => r.roNo ?? "Overhead", className: "hidden md:table-cell",
      cell: (r) =>
        r.roNo && r.repairOrderId ? (
          <Link href={`/repair-orders/${r.repairOrderId}`} className="font-mono text-xs font-medium text-primary underline underline-offset-4 hover:text-primary/80">{r.roNo}</Link>
        ) : <span className="text-muted-foreground">Overhead</span>,
    },
    ...(showEnteredBy ? [{ id: "enteredBy", title: "Entered by", value: (r: ExpenseRow) => r.enteredBy, className: "hidden lg:table-cell" }] : []),
    { id: "created", title: "Created", value: (r) => r.createdAt, cell: (r) => <CreatedAt value={r.createdAt} />, className: "hidden lg:table-cell" },
    { id: "status", title: "Status", value: (r) => r.status, cell: (r) => <StatusBadge status={r.status} /> },
    { id: "amount", title: "Amount", value: (r) => r.amount, cell: (r) => formatMoney(r.amount), numeric: true },
    {
      title: "Action", value: () => "", sortable: false, hideable: false, className: "text-right",
      cell: (r) => (
        <div className="flex items-center justify-end gap-1">
          <ViewDetailsButton href={`/expenses/${r.id}`} name={`${CATEGORY_LABELS[r.category]} expense`} />
        </div>
      ),
    },
  ]
  return (
    <DataTableList
      rows={rows} columns={columns} noun="expenses" searchHint="Description, category, repair order or status"
      cards={{ of: (r) => r.status, options: [{ value: "pending", label: "Pending" }, { value: "completed", label: "Completed" }, { value: "cancelled", label: "Cancelled" }] }} server={paging}
    />
  )
}
