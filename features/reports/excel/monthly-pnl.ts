import type { Workbook } from "exceljs"
import { addReportSheet, type ReportColumn } from "@/lib/excel/report-sheet"
import { COLORS, FORMATS, font, solid } from "@/lib/excel/theme"
import type { MonthlyPnlRow } from "../reports.queries"
import { excelDate, type ExportContext } from "./shared"

/** Monthly P&L: A4 portrait. Profit and margin are formulas; the footer block adds shop overhead and net profit. */
export function addMonthlyPnlSheet(workbook: Workbook, rows: MonthlyPnlRow[], ctx: ExportContext) {
  // MONTH, TOTAL QUOTATION, ACTUAL EXPENSES and PROFIT are the client's SUMMARY sheet, in its order and wording; the rest follow.
  const columns: ReportColumn<MonthlyPnlRow>[] = [
    { key: "month", header: "MONTH", width: 14, kind: "month", value: (r) => excelDate(r.month) },
    { key: "quotation", header: "TOTAL QUOTATION", width: 17, kind: "money", value: (r) => r.totalQuotation },
    { key: "expense", header: "ACTUAL EXPENSES", width: 17, kind: "money", value: (r) => r.actualExpense },
    {
      key: "profit", header: "PROFIT", width: 17, kind: "money",
      value: (r, { row, col }) => ({ formula: `${col("quotation")}${row}-${col("overtime")}${row}-${col("expense")}${row}`, result: r.profit }),
    },
    { key: "overtime", header: "MECHANIC OVERTIME", width: 17, kind: "money", value: (r) => r.mechanicOvertime },
    {
      key: "margin", header: "MARGIN", width: 10, kind: "percent",
      value: (r, { row, col }) => ({ formula: `IF(${col("quotation")}${row}=0,"",${col("profit")}${row}/${col("quotation")}${row})`, result: r.totalQuotation === 0 ? "" : r.profit / r.totalQuotation }),
    },
    { key: "jobs", header: "JOBS", width: 8, kind: "count", value: (r) => r.roCount },
  ]
  const sum = (key: string) => ({ first, last, col }: { first: number; last: number; col: (k: string) => string }) => ({
    formula: `SUM(${col(key)}${first}:${col(key)}${last})`,
    result: rows.reduce((t, r) => t + ({ quotation: r.totalQuotation, overtime: r.mechanicOvertime, expense: r.actualExpense, profit: r.profit, jobs: r.roCount } as Record<string, number>)[key], 0),
  })
  const quotation = rows.reduce((t, r) => t + r.totalQuotation, 0)
  const profit = rows.reduce((t, r) => t + r.profit, 0)
  const overhead = rows.reduce((t, r) => t + r.overheadExpense, 0)

  addReportSheet(workbook, {
    name: "Monthly P&L",
    title: "Monthly profit and loss",
    periodLine: `${ctx.periodText} · Completed repair orders only`,
    generatedLine: ctx.generatedLine,
    orientation: "portrait",
    columns,
    rows,
    totals: {
      label: "GRAND TOTAL",
      cells: {
        quotation: sum("quotation"), overtime: sum("overtime"), expense: sum("expense"), profit: sum("profit"), jobs: sum("jobs"),
        margin: ({ last, col }) => ({
          formula: `IF(${col("quotation")}${last + 1}=0,"",${col("profit")}${last + 1}/${col("quotation")}${last + 1})`,
          result: quotation === 0 ? "" : profit / quotation,
        }),
      },
    },
    notes: ["Profit = total quotation - mechanic overtime - actual expense (completed expenses only). Months follow the repair order date."],
    afterTable: (ws, row, { last, col }) => {
      // Shop overhead (expenses with no repair order) is not part of any order's profit; it is taken off here.
      const profitRef = `${col("profit")}${last + 1}`
      const lines: Array<[string, number | { formula: string; result: number }]> = [
        ["Shop overhead (no repair order)", overhead],
        ["Net profit (profit - shop overhead)", { formula: `${profitRef}-${col("profit")}${row}`, result: profit - overhead }],
      ]
      lines.forEach(([label, value], i) => {
        const r = row + i
        ws.mergeCells(r, 1, r, 3)
        const l = ws.getCell(r, 1)
        l.value = label
        l.font = font({ bold: i === 1, color: { argb: COLORS.navyText } })
        // The amounts sit under the PROFIT column (D), so the formula can subtract in place.
        const v = ws.getCell(r, 4)
        v.value = value
        v.numFmt = FORMATS.money
        v.font = font({ bold: true, color: { argb: COLORS.navyText } })
        v.fill = solid(COLORS.slate200)
        v.alignment = { horizontal: "right" }
      })
      return row + lines.length
    },
  })
}
