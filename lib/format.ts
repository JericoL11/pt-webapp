const DATE = new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeZone: "UTC" })
const MONEY = new Intl.NumberFormat("en-PH", { style: "currency", currency: "PHP" })

/** "2026-12-21" (a date column) becomes "Dec 21, 2026". Blank gives an em dash. */
export function formatDate(value: string | null | undefined): string {
  if (!value) return "—"
  const date = new Date(`${value}T00:00:00Z`)
  return Number.isNaN(date.getTime()) ? "—" : DATE.format(date)
}

const MANILA_DAY = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Manila" })
const MANILA_TIME = new Intl.DateTimeFormat("en-US", { timeZone: "Asia/Manila", hour: "numeric", minute: "2-digit", hour12: true })

/** The Manila day (yyyy-mm-dd) of a database timestamp, for `formatDate`. */
export function manilaDay(timestamp: string): string {
  return MANILA_DAY.format(new Date(timestamp))
}

/** "2:00 PM": the Manila time (12-hour) of a database timestamp. */
export function formatTime(timestamp: string): string {
  return MANILA_TIME.format(new Date(timestamp))
}

/** 1234.5 becomes "₱1,234.50". Null gives an em dash. */
export function formatMoney(value: number | null | undefined): string {
  return value === null || value === undefined ? "—" : MONEY.format(value)
}
