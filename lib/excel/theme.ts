/** Fonts, colors, number formats and borders of every Excel export. The only place they are defined (see the excel-reports skill). */
import type { Borders, Fill, Font } from "exceljs"

export const COLORS = {
  navy: "FF1E3A5F",
  navyText: "FF0F2742",
  amber: "FFF59E0B",
  slate50: "FFF8FAFC",
  slate200: "FFE2E8F0",
  slate400: "FF94A3B8",
  slate600: "FF475569",
  white: "FFFFFFFF",
} as const

/** Chip colors: the same as the app's status badges. Fill and text. */
export const CHIPS: Record<string, { fill: string; text: string }> = {
  Pending: { fill: "FFFEF3C7", text: "FF92400E" },
  Completed: { fill: "FFDCFCE7", text: "FF166534" },
  Paid: { fill: "FFDCFCE7", text: "FF166534" },
  Cancelled: { fill: "FFFEE2E2", text: "FF991B1B" },
  Unpaid: { fill: "FFFEE2E2", text: "FF991B1B" },
  Partial: { fill: "FFFFEDD5", text: "FF9A3412" },
  Warranty: { fill: "FFDBEAFE", text: "FF1E40AF" },
  "0–30 days": { fill: "FFF1F5F9", text: "FF334155" },
  "31–60 days": { fill: "FFFEF3C7", text: "FF92400E" },
  "61–90 days": { fill: "FFFFEDD5", text: "FF9A3412" },
  "Over 90 days": { fill: "FFFEE2E2", text: "FF991B1B" },
}

export const FONT_NAME = "Arial"
export const font = (options: Partial<Font> = {}): Partial<Font> => ({ name: FONT_NAME, size: 10, ...options })
export const solid = (argb: string): Fill => ({ type: "pattern", pattern: "solid", fgColor: { argb } })

export const FORMATS = {
  money: '"₱"#,##0.00;[Red]("₱"#,##0.00);"-"',
  percent: "0.0%;[Red](0.0%);\"-\"",
  date: "dd-mmm-yyyy",
  month: "mmm yyyy",
  count: "#,##0",
} as const

export const rowBorder: Partial<Borders> = { bottom: { style: "thin", color: { argb: COLORS.slate200 } } }
export const totalsBorder: Partial<Borders> = {
  top: { style: "thin", color: { argb: COLORS.navy } },
  bottom: { style: "double", color: { argb: COLORS.navy } },
}
