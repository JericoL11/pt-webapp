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

/** "2026-03" moved by `delta` months ("2026-03", -3 gives "2025-12"). */
export function shiftMonth(month: string, delta: number): string {
  return fromIndex(monthIndex(month) + delta)
}

/** How many months a period covers. */
export function monthsIn(period: ReportPeriod): number {
  return monthIndex(period.to) - monthIndex(period.from) + 1
}

/** The period of the same length that ends the month before this one starts: what a headline number is compared with. */
export function previousPeriod(period: ReportPeriod): ReportPeriod {
  const length = monthsIn(period)
  return { from: shiftMonth(period.from, -length), to: shiftMonth(period.from, -1) }
}

/** The quick choices above the month pickers. `today` is an ISO date (Asia/Manila). */
export function periodPresets(today: string): { key: string; label: string; period: ReportPeriod }[] {
  const now = today.slice(0, 7)
  const year = Number(today.slice(0, 4))
  return [
    { key: "month", label: "This month", period: { from: now, to: now } },
    { key: "3m", label: "Last 3 months", period: { from: shiftMonth(now, -2), to: now } },
    { key: "12m", label: "Last 12 months", period: { from: shiftMonth(now, -11), to: now } },
    { key: "year", label: "This year", period: { from: `${year}-01`, to: now } },
    { key: "last-year", label: "Last year", period: { from: `${year - 1}-01`, to: `${year - 1}-12` } },
  ]
}

/**
 * The sections of the Reports page, one tab each (`?tab=`), in two groups so nobody wonders what the date range does: the "By period" tabs
 * follow it (and show the date range picker and the period tiles); the "Overall" tabs never do, so those two controls are not shown on them.
 * `note` is what an Overall tab says in their place.
 */
export const REPORT_TABS = [
  { value: "profit", label: "Profit and loss", group: "By period", usesPeriod: true },
  { value: "repair-orders", label: "Repair orders", group: "By period", usesPeriod: true },
  { value: "mechanics", label: "Mechanics", group: "By period", usesPeriod: true },
  { value: "warranty", label: "Warranty", group: "By period", usesPeriod: true },
  { value: "expenses", label: "Expenses", group: "By period", usesPeriod: true },
  { value: "collectibles", label: "Collectibles", group: "Overall", usesPeriod: false, note: "As of today: every completed order that still has a balance, whenever it was done." },
  { value: "customers", label: "Customers", group: "Overall", usesPeriod: false, note: "All time: what each customer has been billed and has paid." },
] as const
export type ReportTab = (typeof REPORT_TABS)[number]["value"]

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
/** The Collectibles tab can show one group (`?aging=over-90`): the value in the address and the group it means. */
export const AGING_FILTERS = [
  { value: "0-30", bucket: "0–30 days" },
  { value: "31-60", bucket: "31–60 days" },
  { value: "61-90", bucket: "61–90 days" },
  { value: "over-90", bucket: "Over 90 days" },
] as const satisfies readonly { value: string; bucket: AgingBucket }[]

/** How long a completed order has waited for its payment, in the groups the office uses. */
export function agingBucket(days: number): AgingBucket {
  if (days <= 30) return "0–30 days"
  if (days <= 60) return "31–60 days"
  if (days <= 90) return "61–90 days"
  return "Over 90 days"
}

/** The reports that can be downloaded as Excel (the `[report]` part of the export route). */
export const EXPORT_REPORTS = ["monthly-pnl", "repair-orders", "mechanics", "warranty", "expenses", "collectibles", "customers", "all"] as const
export type ExportReport = (typeof EXPORT_REPORTS)[number]
