import type { Workbook } from "exceljs"
import { addReportSheet, type ReportColumn } from "@/lib/excel/report-sheet"
import { COLORS, FORMATS, font, rowBorder, solid } from "@/lib/excel/theme"
import { CATEGORY_LABELS, EXPENSE_CATEGORIES } from "@/features/expenses/expenses.schema"
import type { ReportExpenseRow } from "../reports.queries"
import { excelDate, type ExportContext } from "./shared"

const STATUS_WORD = { pending: "Pending", completed: "Completed", cancelled: "Cancelled" } as const

/** Expenses: A4 portrait. Only completed expenses are added up (SUMIFS), the same rule as the profit; a "By category" block follows. */
export function addExpensesSheet(workbook: Workbook, rows: ReportExpenseRow[], ctx: ExportContext) {
  const columns: ReportColumn<ReportExpenseRow>[] = [
    { key: "date", header: "Date", width: 13, kind: "date", value: (r) => excelDate(r.expenseDate) },
    { key: "ro", header: "RO #", width: 11, kind: "text", value: (r) => r.roNo ?? "Overhead" },
    { key: "category", header: "Category", width: 18, kind: "text", value: (r) => r.categoryLabel },
    { key: "description", header: "Description", width: 40, kind: "text", wrap: true, value: (r) => r.description ?? "" },
    { key: "amount", header: "Amount", width: 16, kind: "money", value: (r) => r.amount },
    { key: "status", header: "Status", width: 13, kind: "chip", chips: ["Pending", "Completed", "Cancelled"], value: (r) => STATUS_WORD[r.status] },
  ]
  const completed = rows.filter((r) => r.status === "completed")

  addReportSheet(workbook, {
    name: "Expenses",
    title: "Expenses",
    periodLine: `${ctx.periodText} · Totals count completed expenses only`,
    generatedLine: ctx.generatedLine,
    orientation: "portrait",
    columns,
    rows,
    totals: {
      label: "Total (completed)",
      cells: {
        amount: ({ first, last, col }) => ({
          formula: `SUMIFS(${col("amount")}${first}:${col("amount")}${last},${col("status")}${first}:${col("status")}${last},"Completed")`,
          result: completed.reduce((t, r) => t + r.amount, 0),
        }),
      },
    },
    afterTable: (ws, start, { first, last, col }) => {
      let row = start
      const title = ws.getCell(row, 1)
      title.value = "By category (completed)"
      title.font = font({ size: 11, bold: true, color: { argb: COLORS.navyText } })
      row += 1
      for (const category of EXPENSE_CATEGORIES) {
        const label = CATEGORY_LABELS[category]
        ws.mergeCells(row, 1, row, 4)
        const l = ws.getCell(row, 1)
        l.value = label
        l.font = font()
        l.border = rowBorder
        const v = ws.getCell(row, 5)
        v.value = {
          formula: `SUMIFS(${col("amount")}${first}:${col("amount")}${last},${col("category")}${first}:${col("category")}${last},"${label}",${col("status")}${first}:${col("status")}${last},"Completed")`,
          result: completed.filter((r) => r.category === category).reduce((t, r) => t + r.amount, 0),
        }
        v.numFmt = FORMATS.money
        v.font = font()
        v.border = rowBorder
        v.alignment = { horizontal: "right" }
        row += 1
      }
      const sumCell = ws.getCell(row, 5)
      sumCell.value = { formula: `SUM(E${start + 1}:E${row - 1})`, result: completed.reduce((t, r) => t + r.amount, 0) }
      sumCell.numFmt = FORMATS.money
      sumCell.font = font({ bold: true, color: { argb: COLORS.navyText } })
      sumCell.fill = solid(COLORS.slate200)
      sumCell.alignment = { horizontal: "right" }
      ws.mergeCells(row, 1, row, 4)
      const sumLabel = ws.getCell(row, 1)
      sumLabel.value = "All categories"
      sumLabel.font = font({ bold: true, color: { argb: COLORS.navyText } })
      sumLabel.fill = solid(COLORS.slate200)
      return row
    },
  })
}
