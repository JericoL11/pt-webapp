import type { Workbook } from "exceljs"
import { addReportSheet, type ReportColumn } from "@/lib/excel/report-sheet"
import type { ReportRepairOrderRow } from "../reports.queries"
import { excelDate, type ExportContext } from "./shared"

const STATUS_WORD = { pending: "Pending", completed: "Completed", cancelled: "Cancelled" } as const

const quotationOf = (r: ReportRepairOrderRow) => r.partsCharge + r.laborCharge + r.mobilization + r.miscellaneous - r.discount + r.vat

/** "CUSTOMER / PLATE" in one cell, the way the client's monthly sheets write it (the unit's plate, chassis or serial number, else its type). */
function projectCustomer(r: ReportRepairOrderRow): string {
  const unit = r.plateNo ?? r.unitType
  return unit ? `${r.customerName} / ${unit}` : r.customerName
}

/**
 * Repair orders: A4 landscape. The columns follow the client's own monthly sheet (EXPENSES AND PROFIT REPORTS), in the
 * same order and wording with DISCOUNT added after the charges, so the two can be read side by side; STATUS and BALANCE come after them. Total quotation, profit and the
 * totals are formulas; the totals count completed orders only (SUMIFS on STATUS).
 */
export function addRepairOrdersSheet(workbook: Workbook, rows: ReportRepairOrderRow[], ctx: ExportContext) {
  const columns: ReportColumn<ReportRepairOrderRow>[] = [
    { key: "ro", header: "RO#", width: 11, kind: "text", value: (r) => r.roNo },
    { key: "date", header: "RO DATE", width: 13, kind: "date", value: (r) => excelDate(r.roDate) },
    { key: "mechanic", header: "MECHANIC", width: 28, kind: "text", wrap: true, value: (r) => r.mechanics.join(", ") },
    { key: "project", header: "PROJECTS/CUSTOMERS", width: 42, kind: "text", wrap: true, value: projectCustomer },
    { key: "parts", header: "SPARE PARTS", width: 15, kind: "money", value: (r) => r.partsCharge },
    { key: "labor", header: "LABOR CHARGE", width: 15, kind: "money", value: (r) => r.laborCharge },
    { key: "mobilization", header: "MOBILIZATION", width: 15, kind: "money", value: (r) => r.mobilization },
    { key: "misc", header: "MISCELLANEOUS", width: 18, kind: "money", value: (r) => r.miscellaneous },
    { key: "discount", header: "DISCOUNT", width: 14, kind: "money", value: (r) => r.discount },
    { key: "vat", header: "VAT", width: 13, kind: "money", value: (r) => r.vat },
    {
      key: "quotation", header: "TOTAL QUOTATION", width: 16, kind: "money",
      value: (r, { row, col }) => ({ formula: `${col("parts")}${row}+${col("labor")}${row}+${col("mobilization")}${row}+${col("misc")}${row}-${col("discount")}${row}+${col("vat")}${row}`, result: quotationOf(r) }),
    },
    { key: "overtime", header: "MECHANIC OVERTIME", width: 16, kind: "money", value: (r) => r.mechanicOvertime },
    { key: "expense", header: "ACTUAL EXPENSE", width: 16, kind: "money", value: (r) => r.actualExpense },
    {
      key: "profit", header: "PROFIT", width: 16, kind: "money",
      value: (r, { row, col }) => ({
        formula: `${col("quotation")}${row}-${col("overtime")}${row}-${col("expense")}${row}`,
        result: quotationOf(r) - r.mechanicOvertime - r.actualExpense,
      }),
    },
    // The client writes the date of payment here, or "Collectible" while a finished job is unpaid.
    {
      key: "paymentDate", header: "PAYMENT DATE", width: 15, kind: "date",
      value: (r) => (r.lastPaymentDate ? excelDate(r.lastPaymentDate) : r.status === "completed" && quotationOf(r) - r.amountPaid > 0 ? "Collectible" : ""),
    },
    { key: "status", header: "STATUS", width: 12, kind: "chip", chips: ["Pending", "Completed", "Cancelled"], value: (r) => STATUS_WORD[r.status] },
    { key: "balance", header: "BALANCE", width: 15, kind: "money", value: (r) => quotationOf(r) - r.amountPaid },
  ]
  const completed = rows.filter((r) => r.status === "completed")
  const totals: Record<string, (r: ReportRepairOrderRow) => number> = {
    parts: (r) => r.partsCharge, labor: (r) => r.laborCharge, mobilization: (r) => r.mobilization, misc: (r) => r.miscellaneous, discount: (r) => r.discount, vat: (r) => r.vat, quotation: quotationOf,
    overtime: (r) => r.mechanicOvertime, expense: (r) => r.actualExpense, profit: (r) => quotationOf(r) - r.mechanicOvertime - r.actualExpense,
    balance: (r) => quotationOf(r) - r.amountPaid,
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
    totals: { label: "TOTAL (completed)", cells },
    notes: [
      "MECHANIC is the people who completed a task on the order. PAYMENT DATE is the latest payment; Collectible means a completed order that is not fully paid.",
    ],
  })
}
