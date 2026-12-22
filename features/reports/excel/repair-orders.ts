import type { Workbook } from "exceljs"
import { addReportSheet, type ReportColumn } from "@/lib/excel/report-sheet"
import type { ReportRepairOrderRow } from "../reports.queries"
import { excelDate, type ExportContext } from "./shared"

const STATUS_WORD = { pending: "Pending", completed: "Completed", cancelled: "Cancelled" } as const
const PAYMENT_WORD = { paid: "Paid", partial: "Partial", unpaid: "Unpaid" } as const

/** Repair orders: A4 landscape. Quotation, profit and balance are formulas; totals count completed orders only (SUMIFS on Status). */
export function addRepairOrdersSheet(workbook: Workbook, rows: ReportRepairOrderRow[], ctx: ExportContext) {
  const columns: ReportColumn<ReportRepairOrderRow>[] = [
    { key: "ro", header: "RO #", width: 11, kind: "text", value: (r) => r.roNo },
    { key: "date", header: "Date", width: 13, kind: "date", value: (r) => excelDate(r.roDate) },
    { key: "customer", header: "Customer", width: 28, kind: "text", wrap: true, value: (r) => (r.isVip ? `★ ${r.customerName}` : r.customerName) },
    { key: "unit", header: "Unit", width: 16, kind: "text", value: (r) => r.unitType ?? "" },
    { key: "plate", header: "Plate / C# / S#", width: 15, kind: "text", value: (r) => r.plateNo ?? "" },
    { key: "mechanics", header: "Mechanics", width: 26, kind: "text", wrap: true, value: (r) => r.mechanics.join(", ") },
    { key: "warranty", header: "Warranty", width: 11, kind: "chip", chips: ["Warranty"], value: (r) => (r.isWarranty ? "Warranty" : "") },
    { key: "labor", header: "Labor", width: 14, kind: "money", value: (r) => r.laborCharge },
    { key: "mobilization", header: "Mobilization", width: 14, kind: "money", value: (r) => r.mobilization },
    { key: "misc", header: "Misc.", width: 14, kind: "money", value: (r) => r.miscellaneous },
    {
      key: "quotation", header: "Total quotation", width: 16, kind: "money",
      value: (r, { row, col }) => ({ formula: `${col("labor")}${row}+${col("mobilization")}${row}+${col("misc")}${row}`, result: r.laborCharge + r.mobilization + r.miscellaneous }),
    },
    { key: "overtime", header: "Overtime", width: 14, kind: "money", value: (r) => r.mechanicOvertime },
    { key: "expense", header: "Actual expense", width: 15, kind: "money", value: (r) => r.actualExpense },
    {
      key: "profit", header: "Profit", width: 15, kind: "money",
      value: (r, { row, col }) => ({
        formula: `${col("quotation")}${row}-${col("overtime")}${row}-${col("expense")}${row}`,
        result: r.laborCharge + r.mobilization + r.miscellaneous - r.mechanicOvertime - r.actualExpense,
      }),
    },
    { key: "paid", header: "Paid", width: 14, kind: "money", value: (r) => r.amountPaid },
    {
      key: "balance", header: "Balance", width: 14, kind: "money",
      value: (r, { row, col }) => ({ formula: `${col("quotation")}${row}-${col("paid")}${row}`, result: r.laborCharge + r.mobilization + r.miscellaneous - r.amountPaid }),
    },
    { key: "payment", header: "Payment", width: 11, kind: "chip", chips: ["Paid", "Partial", "Unpaid"], value: (r) => PAYMENT_WORD[r.paymentStatus] },
    { key: "status", header: "Status", width: 12, kind: "chip", chips: ["Pending", "Completed", "Cancelled"], value: (r) => STATUS_WORD[r.status] },
  ]
  const completed = rows.filter((r) => r.status === "completed")
  const quotationOf = (r: ReportRepairOrderRow) => r.laborCharge + r.mobilization + r.miscellaneous
  const totals: Record<string, (r: ReportRepairOrderRow) => number> = {
    labor: (r) => r.laborCharge, mobilization: (r) => r.mobilization, misc: (r) => r.miscellaneous, quotation: quotationOf,
    overtime: (r) => r.mechanicOvertime, expense: (r) => r.actualExpense, profit: (r) => quotationOf(r) - r.mechanicOvertime - r.actualExpense,
    paid: (r) => r.amountPaid, balance: (r) => quotationOf(r) - r.amountPaid,
  }
  const cells: Record<string, (ctx: { first: number; last: number; col: (k: string) => string }) => { formula: string; result: number }> = {}
  for (const [key, pick] of Object.entries(totals)) {
    cells[key] = ({ first, last, col }) => ({
      formula: `SUMIFS(${col(key)}${first}:${col(key)}${last},${col("status")}${first}:${col("status")}${last},"Completed")`,
      result: completed.reduce((t, r) => t + pick(r), 0),
    })
  }

  addReportSheet(workbook, {
    name: "Repair orders",
    title: "Repair orders",
    periodLine: `${ctx.periodText} · Totals count completed orders only`,
    generatedLine: ctx.generatedLine,
    orientation: "landscape",
    columns,
    rows,
    totals: { label: "Total (completed)", cells },
    notes: rows.some((r) => r.isVip) ? ["★ marks a VIP customer. Mechanics are the people who completed a task on the order."] : ["Mechanics are the people who completed a task on the order."],
  })
}
