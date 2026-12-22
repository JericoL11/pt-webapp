import type { Workbook } from "exceljs"
import { addReportSheet, type ReportColumn } from "@/lib/excel/report-sheet"
import type { WarrantyRow } from "../reports.queries"
import { excelDate, type ExportContext } from "./shared"

/** Warranty: A4 portrait. Completed orders under warranty against all the others, by month; the share is a formula. */
export function addWarrantySheet(workbook: Workbook, rows: WarrantyRow[], ctx: ExportContext) {
  const columns: ReportColumn<WarrantyRow>[] = [
    { key: "month", header: "MONTH", width: 14, kind: "month", value: (r) => excelDate(r.month) },
    { key: "warrantyJobs", header: "WARRANTY JOBS", width: 15, kind: "count", value: (r) => r.warrantyJobs },
    { key: "otherJobs", header: "OTHER JOBS", width: 13, kind: "count", value: (r) => r.nonWarrantyJobs },
    { key: "warrantyQuotation", header: "WARRANTY QUOTATION", width: 20, kind: "money", value: (r) => r.warrantyQuotation },
    { key: "otherQuotation", header: "OTHER QUOTATION", width: 18, kind: "money", value: (r) => r.nonWarrantyQuotation },
    {
      key: "share", header: "WARRANTY SHARE", width: 15, kind: "percent",
      value: (r, { row, col }) => ({
        formula: `IF(${col("warrantyJobs")}${row}+${col("otherJobs")}${row}=0,"",${col("warrantyJobs")}${row}/(${col("warrantyJobs")}${row}+${col("otherJobs")}${row}))`,
        result: r.warrantyJobs + r.nonWarrantyJobs === 0 ? "" : r.warrantyJobs / (r.warrantyJobs + r.nonWarrantyJobs),
      }),
    },
  ]
  const total = (key: "warrantyJobs" | "nonWarrantyJobs" | "warrantyQuotation" | "nonWarrantyQuotation", column: string) => ({ first, last, col }: { first: number; last: number; col: (k: string) => string }) => ({
    formula: `SUM(${col(column)}${first}:${col(column)}${last})`,
    result: rows.reduce((t, r) => t + r[key], 0),
  })
  const warranty = rows.reduce((t, r) => t + r.warrantyJobs, 0)
  const other = rows.reduce((t, r) => t + r.nonWarrantyJobs, 0)
  addReportSheet(workbook, {
    name: "Warranty",
    title: "Warranty",
    periodLine: `${ctx.periodText} · Completed repair orders only`,
    generatedLine: ctx.generatedLine,
    orientation: "portrait",
    columns,
    rows,
    totals: {
      label: "TOTAL",
      cells: {
        warrantyJobs: total("warrantyJobs", "warrantyJobs"), otherJobs: total("nonWarrantyJobs", "otherJobs"),
        warrantyQuotation: total("warrantyQuotation", "warrantyQuotation"), otherQuotation: total("nonWarrantyQuotation", "otherQuotation"),
        share: ({ last, col }) => ({
          formula: `IF(${col("warrantyJobs")}${last + 1}+${col("otherJobs")}${last + 1}=0,"",${col("warrantyJobs")}${last + 1}/(${col("warrantyJobs")}${last + 1}+${col("otherJobs")}${last + 1}))`,
          result: warranty + other === 0 ? "" : warranty / (warranty + other),
        }),
      },
    },
  })
}
