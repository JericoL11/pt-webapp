import "server-only"
import type { Workbook } from "exceljs"
import { excelDate, generatedLine, newWorkbook } from "@/features/reports/excel/shared"
import { addReportSheet } from "@/lib/excel/report-sheet"
import { formatDate } from "@/lib/format"
import { NOT_FROM_LIST, type SystemUpdate } from "./updates"

/** The printable copy of System updates, for the walkthrough. */
export function buildUpdatesWorkbook(rows: SystemUpdate[], userName: string, { from, to }: { from?: string; to?: string }): Workbook {
  const now = new Date()
  const workbook = newWorkbook(userName, now)
  addReportSheet<SystemUpdate>(workbook, {
    name: "System updates",
    title: "System updates",
    periodLine: from && to ? `Changes to existing features, ${formatDate(from)} – ${formatDate(to)}` : "Changes to existing features, all dates",
    generatedLine: generatedLine(userName, now),
    orientation: "landscape",
    columns: [
      { key: "date", header: "DATE", width: 13, kind: "date", value: (u) => excelDate(u.date) },
      { key: "module", header: "MODULE", width: 15, kind: "text", value: (u) => u.module },
      { key: "suggestion", header: "CLIENT'S SUGGESTION", width: 46, kind: "text", wrap: true, value: (u) => u.suggestion ?? NOT_FROM_LIST },
      { key: "done", header: "WHAT WE DID", width: 46, kind: "text", wrap: true, value: (u) => u.done },
      { key: "status", header: "STATUS", width: 12, kind: "text", value: (u) => (u.releasedOn ? "Live" : "In testing") },
      { key: "released", header: "RELEASED", width: 13, kind: "date", value: (u) => (u.releasedOn ? excelDate(u.releasedOn) : "") },
    ],
    rows,
  })
  return workbook
}
