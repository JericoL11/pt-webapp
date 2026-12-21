const DATE = new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeZone: "UTC" })
const MONEY = new Intl.NumberFormat("en-PH", { style: "currency", currency: "PHP" })

/** "2026-12-21" (a date column) becomes "Dec 21, 2026". Blank gives an em dash. */
export function formatDate(value: string | null | undefined): string {
  if (!value) return "—"
  const date = new Date(`${value}T00:00:00Z`)
  return Number.isNaN(date.getTime()) ? "—" : DATE.format(date)
}

/** 1234.5 becomes "₱1,234.50". Null gives an em dash. */
export function formatMoney(value: number | null | undefined): string {
  return value === null || value === undefined ? "—" : MONEY.format(value)
}
