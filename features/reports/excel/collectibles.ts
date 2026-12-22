import type { Workbook } from "exceljs"
import { addReportSheet, type ReportColumn } from "@/lib/excel/report-sheet"
import { AGING_BUCKETS } from "../reports.schema"
import type { CollectibleRow } from "../reports.queries"
import { excelDate, type ExportContext } from "./shared"

/** Collectibles: A4 portrait. The balance is a formula; a ★ marks a VIP customer. */
export function addCollectiblesSheet(workbook: Workbook, rows: CollectibleRow[], ctx: ExportContext) {
  const columns: ReportColumn<CollectibleRow>[] = [
    { key: "ro", header: "RO #", width: 11, kind: "text", value: (r) => r.roNo },
    { key: "customer", header: "Customer", width: 30, kind: "text", wrap: true, value: (r) => (r.isVip ? `★ ${r.customerName}` : r.customerName) },
    { key: "date", header: "Order date", width: 13, kind: "date", value: (r) => excelDate(r.roDate) },
    { key: "quotation", header: "Total quotation", width: 16, kind: "money", value: (r) => r.totalQuotation },
    { key: "paid", header: "Paid", width: 16, kind: "money", value: (r) => r.amountPaid },
    {
      key: "balance", header: "Balance", width: 16, kind: "money",
      value: (r, { row, col }) => ({ formula: `${col("quotation")}${row}-${col("paid")}${row}`, result: r.balance }),
    },
    { key: "days", header: "Days unpaid", width: 11, kind: "count", value: (r) => r.daysOutstanding },
    { key: "aging", header: "Aging", width: 14, kind: "chip", chips: [...AGING_BUCKETS], value: (r) => r.aging },
  ]
  const total = (key: "totalQuotation" | "amountPaid" | "balance", column: string) => ({ first, last, col }: { first: number; last: number; col: (k: string) => string }) => ({
    formula: `SUM(${col(column)}${first}:${col(column)}${last})`,
    result: rows.reduce((t, r) => t + r[key], 0),
  })

  addReportSheet(workbook, {
    name: "Collectibles",
    title: "Collectibles",
    periodLine: "Completed repair orders with a balance, as of the day this file was made",
    generatedLine: ctx.generatedLine,
    orientation: "portrait",
    columns,
    rows,
    totals: { label: "Total to collect", cells: { quotation: total("totalQuotation", "quotation"), paid: total("amountPaid", "paid"), balance: total("balance", "balance") } },
    notes: rows.some((r) => r.isVip) ? ["★ marks a VIP customer. Days are counted from the repair order's date."] : ["Days are counted from the repair order's date."],
  })
}
