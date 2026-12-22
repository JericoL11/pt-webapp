import { z } from "zod"

/** A month as the URL and the forms carry it: "2026-03". */
const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/
/** Most months one report may cover, so a typo cannot ask the database for a century. */
export const MAX_PERIOD_MONTHS = 36

export type ReportPeriod = {
  /** First month, "2026-01". */
  from: string
  /** Last month, "2026-12" (the whole month is included). */
  to: string
}

/** The query string of the Reports page and of the Excel export: ?from=2026-01&to=2026-12. Both are optional. */
export const periodQuerySchema = z.object({
  from: z.string().regex(MONTH).optional().catch(undefined),
  to: z.string().regex(MONTH).optional().catch(undefined),
})

function monthIndex(month: string) {
  const [y, m] = month.split("-").map(Number)
  return y * 12 + (m - 1)
}
function fromIndex(index: number) {
  return `${Math.floor(index / 12)}-${String((index % 12) + 1).padStart(2, "0")}`
}

/**
 * The period to report on. Missing months default to January of this year through the current month; a "to"
 * before "from" is swapped; a period longer than MAX_PERIOD_MONTHS is cut to the most recent months.
 * `today` is passed in (an ISO date, Asia/Manila) so this stays a pure function.
 */
export function resolvePeriod(input: { from?: string; to?: string }, today: string): ReportPeriod {
  const parsed = periodQuerySchema.parse(input)
  const thisMonth = today.slice(0, 7)
  let from = parsed.from ?? `${today.slice(0, 4)}-01`
  let to = parsed.to ?? thisMonth
  if (monthIndex(from) > monthIndex(to)) [from, to] = [to, from]
  if (monthIndex(to) - monthIndex(from) + 1 > MAX_PERIOD_MONTHS) from = fromIndex(monthIndex(to) - MAX_PERIOD_MONTHS + 1)
  return { from, to }
}

/** The first day of the first month, and of the last month: how the report views key their `month` column. */
export function periodMonths(period: ReportPeriod) {
  return { fromDate: `${period.from}-01`, toDate: `${period.to}-01` }
}

/** "January – December 2026", or "March 2026" for one month, in words for headings and the Excel period line. */
export function periodLabel(period: ReportPeriod): string {
  const name = (m: string) => new Intl.DateTimeFormat("en-US", { month: "long", timeZone: "UTC" }).format(new Date(`${m}-01T00:00:00Z`))
  const [fy, ty] = [period.from.slice(0, 4), period.to.slice(0, 4)]
  if (period.from === period.to) return `${name(period.from)} ${fy}`
  return fy === ty ? `${name(period.from)} – ${name(period.to)} ${ty}` : `${name(period.from)} ${fy} – ${name(period.to)} ${ty}`
}

/** "2026-03-01" becomes "Mar 2026". */
export function formatMonth(value: string): string {
  return new Intl.DateTimeFormat("en-US", { month: "short", year: "numeric", timeZone: "UTC" }).format(new Date(`${value.slice(0, 7)}-01T00:00:00Z`))
}

export const AGING_BUCKETS = ["0–30 days", "31–60 days", "61–90 days", "Over 90 days"] as const
export type AgingBucket = (typeof AGING_BUCKETS)[number]

/** How long a completed order has waited for its payment, in the groups the office uses. */
export function agingBucket(days: number): AgingBucket {
  if (days <= 30) return "0–30 days"
  if (days <= 60) return "31–60 days"
  if (days <= 90) return "61–90 days"
  return "Over 90 days"
}

/** The reports that can be downloaded as Excel (the `[report]` part of the export route). */
export const EXPORT_REPORTS = ["monthly-pnl", "repair-orders", "collectibles", "expenses", "all"] as const
export type ExportReport = (typeof EXPORT_REPORTS)[number]
