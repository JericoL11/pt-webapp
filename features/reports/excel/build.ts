import "server-only"
import type { Workbook } from "exceljs"
import { getCollectibles, getMonthlyPnl, listReportExpenses, listReportRepairOrders } from "../reports.queries"
import { periodLabel, type ExportReport, type ReportPeriod } from "../reports.schema"
import { addCollectiblesSheet } from "./collectibles"
import { addExpensesSheet } from "./expenses"
import { addMonthlyPnlSheet } from "./monthly-pnl"
import { addRepairOrdersSheet } from "./repair-orders"
import { generatedLine, newWorkbook } from "./shared"

/** Builds the workbook for one report (or all four, in the catalogue's order). The data comes from the queries, which check the role again. */
export async function buildReportWorkbook(report: ExportReport, period: ReportPeriod, userName: string): Promise<Workbook> {
  const now = new Date()
  const workbook = newWorkbook(userName, now)
  const ctx = { period, periodText: periodLabel(period), generatedLine: generatedLine(userName, now) }
  const all = report === "all"

  if (all || report === "monthly-pnl") addMonthlyPnlSheet(workbook, await getMonthlyPnl(period), ctx)
  if (all || report === "repair-orders") addRepairOrdersSheet(workbook, await listReportRepairOrders(period), ctx)
  if (all || report === "collectibles") addCollectiblesSheet(workbook, await getCollectibles(), ctx)
  if (all || report === "expenses") addExpensesSheet(workbook, await listReportExpenses(period), ctx)
  return workbook
}

const NAMES: Record<ExportReport, string> = {
  "monthly-pnl": "Monthly-PnL",
  "repair-orders": "Repair-orders",
  collectibles: "Collectibles",
  expenses: "Expenses",
  all: "Full-report",
}

/** PT-Cebu_Monthly-PnL_2026-01_to_2026-12.xlsx */
export function reportFilename(report: ExportReport, period: ReportPeriod): string {
  return `PT-Cebu_${NAMES[report]}_${period.from}_to_${period.to}.xlsx`
}
