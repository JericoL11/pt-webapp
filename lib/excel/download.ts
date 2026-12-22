import type { Workbook } from "exceljs"

const XLSX = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"

/** The workbook as a file download. Never cached: it holds the shop's money. */
export async function xlsxResponse(workbook: Workbook, filename: string): Promise<Response> {
  const buffer = await workbook.xlsx.writeBuffer()
  return new Response(buffer as ArrayBuffer, {
    headers: {
      "Content-Type": XLSX,
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "private, no-store",
    },
  })
}
