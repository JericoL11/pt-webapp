import type { Workbook } from "exceljs"
import { addReportSheet, type ReportColumn } from "@/lib/excel/report-sheet"
import type { CustomerRevenueRow } from "../reports.queries"
import type { ExportContext } from "./shared"

/** Per customer: A4 portrait, every customer with a completed order (the page shows the top 20). All time, not limited to the period. */
export function addCustomersSheet(workbook: Workbook, rows: CustomerRevenueRow[], ctx: ExportContext) {
  const columns: ReportColumn<CustomerRevenueRow>[] = [
    { key: "name", header: "CUSTOMER", width: 34, kind: "text", wrap: true, value: (r) => (r.isVip ? `★ ${r.name}` : r.name) },
    { key: "orders", header: "ORDERS", width: 10, kind: "count", value: (r) => r.roCount },
    { key: "quotation", header: "TOTAL QUOTATION", width: 17, kind: "money", value: (r) => r.totalQuotation },
    { key: "profit", header: "PROFIT", width: 17, kind: "money", value: (r) => r.profit },
    { key: "paid", header: "PAID", width: 17, kind: "money", value: (r) => r.amountPaid },
    {
      key: "balance", header: "BALANCE", width: 17, kind: "money",
      value: (r, { row, col }) => ({ formula: `${col("quotation")}${row}-${col("paid")}${row}`, result: r.balance }),
    },
  ]
  const sum = (key: "roCount" | "totalQuotation" | "profit" | "amountPaid" | "balance", column: string) => ({ first, last, col }: { first: number; last: number; col: (k: string) => string }) => ({
    formula: `SUM(${col(column)}${first}:${col(column)}${last})`,
    result: rows.reduce((t, r) => t + r[key], 0),
  })
  addReportSheet(workbook, {
    name: "Per customer",
    title: "Per customer",
    periodLine: "All completed repair orders, all time",
    generatedLine: ctx.generatedLine,
    orientation: "portrait",
    columns,
    rows,
    totals: {
      label: "TOTAL",
      cells: { orders: sum("roCount", "orders"), quotation: sum("totalQuotation", "quotation"), profit: sum("profit", "profit"), paid: sum("amountPaid", "paid"), balance: sum("balance", "balance") },
    },
    notes: rows.some((r) => r.isVip) ? ["★ marks a VIP customer."] : [],
  })
}
