import ExcelJS from "exceljs"
import type { ReportPeriod } from "../reports.schema"

/** What every builder needs besides its data: who asked, when, and for which months. */
export type ExportContext = { period: ReportPeriod; periodText: string; generatedLine: string }

/** A date column value as a real Excel date (never text). */
export function excelDate(value: string): Date {
  return new Date(`${value.slice(0, 10)}T00:00:00Z`)
}

/** "Generated Dec 22, 2026, 4:05 PM by Maria Santos", in Manila time. */
export function generatedLine(user: string, now: Date): string {
  const when = new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Manila" }).format(now)
  return `Generated ${when} by ${user}`
}

export function newWorkbook(user: string, now: Date): ExcelJS.Workbook {
  const workbook = new ExcelJS.Workbook()
  workbook.creator = user
  workbook.created = now
  // Excel computes every formula when the file opens, so a corrected number flows through.
  workbook.calcProperties.fullCalcOnLoad = true
  return workbook
}
