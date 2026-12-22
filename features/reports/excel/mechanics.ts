import type { Workbook } from "exceljs"
import { addReportSheet, type ReportColumn } from "@/lib/excel/report-sheet"
import type { MechanicJobsRow } from "../reports.queries"
import type { ExportContext } from "./shared"

const titleCase = (value: string | null) => (value ? value.replace(/_/g, " ").replace(/^\w/, (c) => c.toUpperCase()) : "—")

/** Per mechanic: A4 portrait. An order counts for each person who completed a task on it; its quotation is shared equally between them. */
export function addMechanicsSheet(workbook: Workbook, rows: MechanicJobsRow[], ctx: ExportContext) {
  const columns: ReportColumn<MechanicJobsRow>[] = [
    { key: "no", header: "NO.", width: 11, kind: "text", value: (r) => r.employeeNo },
    { key: "name", header: "MECHANIC", width: 30, kind: "text", wrap: true, value: (r) => r.name },
    { key: "position", header: "POSITION", width: 18, kind: "text", value: (r) => titleCase(r.position) },
    { key: "jobs", header: "ORDERS", width: 10, kind: "count", value: (r) => r.jobs },
    { key: "tasks", header: "TASKS", width: 10, kind: "count", value: (r) => r.tasks },
    { key: "revenue", header: "REVENUE SHARE", width: 17, kind: "money", value: (r) => r.revenue },
  ]
  const sum = (key: "tasks" | "revenue") => ({ first, last, col }: { first: number; last: number; col: (k: string) => string }) => ({
    formula: `SUM(${col(key)}${first}:${col(key)}${last})`,
    result: rows.reduce((t, r) => t + r[key], 0),
  })
  addReportSheet(workbook, {
    name: "Per mechanic",
    title: "Per mechanic",
    periodLine: `${ctx.periodText} · Completed tasks on completed repair orders`,
    generatedLine: ctx.generatedLine,
    orientation: "portrait",
    columns,
    rows,
    totals: { label: "TOTAL", cells: { tasks: sum("tasks"), revenue: sum("revenue") } },
    notes: ["An order counts for a person who completed at least one task on it. Its quotation is shared equally between the people who did."],
  })
}
