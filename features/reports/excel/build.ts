import "server-only"
import type { Workbook } from "exceljs"
import {
  getCollectibles, getCustomerRevenue, getMechanicJobs, getMonthlyPnl, getWarrantySummary, listReportExpenses, listReportRepairOrders,
} from "../reports.queries"
import { AGING_FILTERS, periodLabel, type ExportReport, type ReportPeriod } from "../reports.schema"
import { addCollectiblesSheet } from "./collectibles"
import { addCustomersSheet } from "./customers"
import { addExpensesSheet } from "./expenses"
import { addMechanicsSheet } from "./mechanics"
import { addMonthlyPnlSheet } from "./monthly-pnl"
import { addRepairOrdersSheet } from "./repair-orders"
import { generatedLine, newWorkbook } from "./shared"
import { addWarrantySheet } from "./warranty"

/** Builds the workbook for one report (or all of them, in the order of the Reports page). The data comes from the queries, which check the role again. */
export async function buildReportWorkbook(report: ExportReport, period: ReportPeriod, userName: string, options: { aging?: string } = {}): Promise<Workbook> {
  const now = new Date()
  const workbook = newWorkbook(userName, now)
  const ctx = { period, periodText: periodLabel(period), generatedLine: generatedLine(userName, now) }
  const all = report === "all"

  if (all || report === "monthly-pnl") addMonthlyPnlSheet(workbook, await getMonthlyPnl(period), ctx)
  if (all || report === "repair-orders") addRepairOrdersSheet(workbook, await listReportRepairOrders(period), ctx)
  if (all || report === "mechanics") addMechanicsSheet(workbook, await getMechanicJobs(period), ctx)
  if (all || report === "warranty") addWarrantySheet(workbook, await getWarrantySummary(period), ctx)
  if (all || report === "expenses") addExpensesSheet(workbook, await listReportExpenses(period), ctx)
  if (all || report === "collectibles") {
    // The same group the page shows when it is filtered (`?aging=over-90`); the full report always has every group.
    const group = AGING_FILTERS.find((a) => a.value === options.aging)
    const rows = await getCollectibles()
    addCollectiblesSheet(workbook, group && !all ? rows.filter((r) => r.aging === group.bucket) : rows, ctx)
  }
  if (all || report === "customers") addCustomersSheet(workbook, await getCustomerRevenue(), ctx)
  return workbook
}

const NAMES: Record<ExportReport, string> = {
  "monthly-pnl": "Monthly-PnL",
  "repair-orders": "Repair-orders",
  mechanics: "Per-mechanic",
  warranty: "Warranty",
  expenses: "Expenses",
  collectibles: "Collectibles",
  customers: "Per-customer",
  all: "Full-report",
}

/**
 * PT-Cebu_Monthly-PnL_2026-01_to_2026-12.xlsx. A report that does not use the period (Collectibles is as of today, Customers is all time) is named
 * with today's date instead, so the name never suggests dates that were not used: PT-Cebu_Collectibles_2026-12-22.xlsx, and
 * PT-Cebu_Collectibles_over-90_2026-12-22.xlsx for one aging group.
 */
export function reportFilename(report: ExportReport, period: ReportPeriod, today: string, aging?: string): string {
  if (report === "collectibles" || report === "customers") {
    const group = report === "collectibles" && AGING_FILTERS.some((a) => a.value === aging) ? `_${aging}` : ""
    return `PT-Cebu_${NAMES[report]}${group}_${today}.xlsx`
  }
  return `PT-Cebu_${NAMES[report]}_${period.from}_to_${period.to}.xlsx`
}
