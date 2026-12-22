import type { CellValue, Workbook, Worksheet } from "exceljs"
import { CHIPS, COLORS, FONT_NAME, FORMATS, font, rowBorder, solid, totalsBorder } from "./theme"

export type ColumnKind = "text" | "date" | "month" | "money" | "percent" | "count" | "chip"

type RowContext = {
  /** The sheet row this record is written to. */
  row: number
  /** The letter of the column with this key ("C"), to write a formula such as `=${col("a")}${row}-${col("b")}${row}`. */
  col: (key: string) => string
}

export type ReportColumn<T> = {
  key: string
  header: string
  /** Characters wide. Never leave a money column at Excel's default: `#####` on paper is a failed report. */
  width: number
  kind: ColumnKind
  /** A value, or `{ formula, result }` (give the result too, so a viewer that does not calculate still shows a number). */
  value: (row: T, ctx: RowContext) => CellValue
  /** Text wraps onto more lines (descriptions, names). */
  wrap?: boolean
  /** For a chip column: the words that get a color (keys of CHIPS). */
  chips?: string[]
}

export type TotalsContext = { first: number; last: number; col: (key: string) => string }

export type ReportSheetOptions<T> = {
  /** Sheet tab name, 31 characters at most. */
  name: string
  title: string
  /** Period and filters in words, e.g. "January – December 2026 · Completed orders only". */
  periodLine: string
  /** "Generated Dec 22, 2026, 4:05 PM by Maria Santos". */
  generatedLine: string
  orientation: "portrait" | "landscape"
  columns: ReportColumn<T>[]
  rows: T[]
  /** The totals row: its label goes in the first column; each cell is a formula over rows `first`..`last`. */
  totals?: { label: string; cells: Record<string, (ctx: TotalsContext) => CellValue> }
  /** Short grey lines under the totals ("★ marks a VIP customer"). */
  notes?: string[]
  /** Extra blocks between the table and the signatures (a "By category" table). Returns the next free row. */
  afterTable?: (ws: Worksheet, nextRow: number, ctx: TotalsContext) => number
}

const HEADER_ROW = 6

const FORMAT: Record<ColumnKind, string | undefined> = {
  text: undefined,
  chip: undefined,
  date: FORMATS.date,
  month: FORMATS.month,
  money: FORMATS.money,
  percent: FORMATS.percent,
  count: FORMATS.count,
}

const ALIGN: Record<ColumnKind, "left" | "center" | "right"> = {
  text: "left", chip: "center", date: "center", month: "left", money: "right", percent: "right", count: "right",
}

/** The title block, the table, the totals, the notes and the signature block of one printable report sheet. See the excel-reports skill. */
export function addReportSheet<T>(workbook: Workbook, options: ReportSheetOptions<T>): Worksheet {
  const { columns, rows } = options
  const ws = workbook.addWorksheet(options.name, {
    views: [{ state: "frozen", ySplit: HEADER_ROW, showGridLines: false }],
    pageSetup: {
      paperSize: 9, // A4
      orientation: options.orientation,
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 0,
      horizontalCentered: true,
      margins: { left: 0.5, right: 0.5, top: 0.6, bottom: 0.6, header: 0.3, footer: 0.3 },
      printTitlesRow: `${HEADER_ROW}:${HEADER_ROW}`,
    },
    headerFooter: {
      oddFooter: `&L&"${FONT_NAME},Regular"&9PT Cebu · ${options.title.replace(/&/g, "&&")}&R&"${FONT_NAME},Regular"&9Page &P of &N`,
    },
  })

  const count = columns.length
  const letters = columns.map((_, i) => ws.getColumn(i + 1).letter)
  const letterOf = (key: string) => {
    const i = columns.findIndex((c) => c.key === key)
    if (i < 0) throw new Error(`Unknown report column: ${key}`)
    return letters[i]
  }
  columns.forEach((c, i) => { ws.getColumn(i + 1).width = c.width })
  const lastLetter = letters[count - 1]

  // Rows 1-4: brand band, title, period, who generated it.
  ws.mergeCells(`A1:${lastLetter}1`)
  ws.getRow(1).height = 28
  for (let c = 1; c <= count; c++) {
    const cell = ws.getCell(1, c)
    cell.fill = solid(COLORS.navy)
    cell.border = { bottom: { style: "medium", color: { argb: COLORS.amber } } }
  }
  const band = ws.getCell("A1")
  band.value = "PT CEBU SERVICE · Fleet & Repair"
  band.font = font({ size: 15, bold: true, color: { argb: COLORS.white } })
  band.alignment = { vertical: "middle", horizontal: "left", indent: 1 }

  ws.getCell("A2").value = options.title
  ws.getCell("A2").font = font({ size: 14, bold: true, color: { argb: COLORS.navyText } })
  ws.getRow(2).height = 24
  ws.getCell("A2").alignment = { vertical: "middle" }
  ws.getCell("A3").value = options.periodLine
  ws.getCell("A3").font = font({ size: 10, color: { argb: COLORS.slate600 } })
  ws.getCell("A4").value = options.generatedLine
  ws.getCell("A4").font = font({ size: 9, color: { argb: COLORS.slate400 } })

  // Row 6: the table header (repeats on every printed page).
  const header = ws.getRow(HEADER_ROW)
  header.height = 30
  columns.forEach((c, i) => {
    const cell = header.getCell(i + 1)
    cell.value = c.header
    cell.font = font({ bold: true, color: { argb: COLORS.white } })
    cell.fill = solid(COLORS.navy)
    cell.alignment = { horizontal: "center", vertical: "middle", wrapText: true }
  })

  // Data rows.
  const first = HEADER_ROW + 1
  let next = first
  rows.forEach((record, index) => {
    const r = first + index
    const row = ws.getRow(r)
    columns.forEach((c, i) => {
      const cell = row.getCell(i + 1)
      cell.value = c.value(record, { row: r, col: letterOf })
      cell.font = font()
      if (FORMAT[c.kind]) cell.numFmt = FORMAT[c.kind] as string
      cell.alignment = { horizontal: ALIGN[c.kind], vertical: c.wrap ? "top" : "middle", wrapText: c.wrap ?? false }
      cell.border = rowBorder
      if (index % 2 === 1) cell.fill = solid(COLORS.slate50)
    })
    next = r + 1
  })
  const last = next - 1

  if (rows.length === 0) {
    ws.mergeCells(first, 1, first, count)
    const cell = ws.getCell(first, 1)
    cell.value = "Nothing to show for this period."
    cell.font = font({ italic: true, color: { argb: COLORS.slate600 } })
    cell.alignment = { horizontal: "center", vertical: "middle" }
    ws.getRow(first).height = 24
    next = first + 1
  } else {
    // Chip colors are conditional formats, so a value typed over during review recolors itself.
    columns.forEach((c, i) => {
      if (c.kind !== "chip" || !c.chips) return
      ws.addConditionalFormatting({
        ref: `${letters[i]}${first}:${letters[i]}${last}`,
        rules: c.chips.map((k, n) => ({
          type: "cellIs" as const,
          operator: "equal" as const,
          priority: n + 1,
          formulae: [`"${k}"`],
          style: {
            font: { bold: true, color: { argb: CHIPS[k].text } },
            fill: { type: "pattern" as const, pattern: "solid" as const, bgColor: { argb: CHIPS[k].fill } },
          },
        })),
      })
    })
    ws.autoFilter = { from: { row: HEADER_ROW, column: 1 }, to: { row: HEADER_ROW, column: count } }
  }

  const ctx: TotalsContext = { first, last, col: letterOf }

  // Totals row: formulas, so a manager can correct a number on paper review and the sheet still adds up.
  if (options.totals && rows.length > 0) {
    const row = ws.getRow(next)
    columns.forEach((c, i) => {
      const cell = row.getCell(i + 1)
      const make = options.totals?.cells[c.key]
      if (i === 0) cell.value = options.totals?.label
      else if (make) cell.value = make(ctx)
      cell.font = font({ bold: true, color: { argb: COLORS.navyText } })
      cell.fill = solid(COLORS.slate200)
      cell.border = totalsBorder
      if (FORMAT[c.kind] && make) cell.numFmt = FORMAT[c.kind] as string
      cell.alignment = { horizontal: i === 0 ? "left" : ALIGN[c.kind], vertical: "middle" }
    })
    next += 1
  }

  for (const note of options.notes ?? []) {
    next += 1
    const cell = ws.getCell(next, 1)
    cell.value = note
    cell.font = font({ size: 9, italic: true, color: { argb: COLORS.slate600 } })
  }

  if (options.afterTable) next = options.afterTable(ws, next + 2, ctx)

  next = addSignatures(ws, columns.map((c) => c.width), next + 3)
  ws.pageSetup.printArea = `A1:${lastLetter}${next}`
  return ws
}

/** Prepared by · Checked by · Approved by: a line, then the name and date hint under each, side by side across the table's width. */
function addSignatures(ws: Worksheet, widths: number[], startRow: number): number {
  const total = widths.reduce((a, b) => a + b, 0)
  const segments: Array<[number, number]> = []
  let from = 1
  let cumulative = 0
  for (let part = 1; part <= 3 && from <= widths.length; part++) {
    let to = from
    if (part === 3) to = widths.length
    else {
      cumulative = widths.slice(0, from - 1).reduce((a, b) => a + b, 0)
      const target = (total * part) / 3
      to = from
      while (to < widths.length && cumulative + widths.slice(from - 1, to).reduce((a, b) => a + b, 0) < target - widths[to - 1] / 2) to++
    }
    segments.push([from, Math.min(to, widths.length)])
    from = to + 1
  }

  const labels = ["Prepared by", "Checked by", "Approved by"]
  const line = startRow
  ws.getRow(line).height = 30
  ws.getRow(line + 1).height = 14
  ws.getRow(line + 2).height = 14
  segments.forEach(([a, b], i) => {
    const width = widths.slice(a - 1, b).reduce((x, y) => x + y, 0)
    for (const [offset, text, style] of [
      [0, "_".repeat(Math.max(8, Math.floor(width * 0.85))), font({ color: { argb: COLORS.slate600 } })],
      [1, labels[i], font({ size: 9, bold: true, color: { argb: COLORS.navyText } })],
      [2, "Name · Signature · Date", font({ size: 9, color: { argb: COLORS.slate400 } })],
    ] as const) {
      if (b > a) ws.mergeCells(line + offset, a, line + offset, b)
      const cell = ws.getCell(line + offset, a)
      cell.value = text
      cell.font = style
      cell.alignment = { horizontal: "center", vertical: offset === 0 ? "bottom" : "middle" }
    }
  })
  return line + 2
}
