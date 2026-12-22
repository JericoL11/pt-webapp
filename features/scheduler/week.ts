// Plain date helpers for the Scheduler week. Dates are "yyyy-mm-dd" strings and all arithmetic is done in UTC, so a server in
// another time zone never shifts a day. Weeks start on Monday.

const MS_DAY = 86_400_000

const toDate = (iso: string) => new Date(`${iso}T00:00:00Z`)
const toIso = (date: Date) => date.toISOString().slice(0, 10)

/** True for a real "yyyy-mm-dd" date (2026-02-30 is not). */
export function isIsoDate(value: string | undefined): value is string {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const d = toDate(value)
  return !Number.isNaN(d.getTime()) && toIso(d) === value
}

export function addDays(iso: string, days: number): string {
  return toIso(new Date(toDate(iso).getTime() + days * MS_DAY))
}

/** The Monday of the week that contains the date. */
export function mondayOf(iso: string): string {
  const day = toDate(iso).getUTCDay() // 0 = Sunday
  return addDays(iso, -((day + 6) % 7))
}

/** The seven days of the week that starts on `monday`. */
export function weekDays(monday: string): string[] {
  return Array.from({ length: 7 }, (_, i) => addDays(monday, i))
}

const SHORT = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", timeZone: "UTC" })
const WEEKDAY = new Intl.DateTimeFormat("en-US", { weekday: "short", timeZone: "UTC" })
const LONG_WEEKDAY = new Intl.DateTimeFormat("en-US", { weekday: "long", month: "short", day: "numeric", timeZone: "UTC" })

/** "Dec 21 – Dec 27, 2026" */
export function weekLabel(monday: string): string {
  const end = addDays(monday, 6)
  return `${SHORT.format(toDate(monday))} – ${SHORT.format(toDate(end))}, ${end.slice(0, 4)}`
}

export const weekdayShort = (iso: string) => WEEKDAY.format(toDate(iso))
export const dayShort = (iso: string) => SHORT.format(toDate(iso))
export const dayLong = (iso: string) => LONG_WEEKDAY.format(toDate(iso))

/** "13:30" becomes "1:30 PM". */
export function timeLabel(value: string | null | undefined): string {
  if (!value) return ""
  const [h, m] = value.split(":").map(Number)
  const hour = h % 12 === 0 ? 12 : h % 12
  return `${hour}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`
}

/** "8:00 AM – 10:30 AM", "From 8:00 AM", or "All day". */
export function timeRange(start: string | null, end: string | null): string {
  if (start && end) return `${timeLabel(start)} – ${timeLabel(end)}`
  if (start) return `From ${timeLabel(start)}`
  return "All day"
}

/** The database gives "08:00:00"; the app uses "08:00". */
export const hhmm = (value: string | null): string | null => (value ? value.slice(0, 5) : null)
