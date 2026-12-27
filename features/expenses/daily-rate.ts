import { formatMoney } from "@/lib/format"

/** What a daily rate share was worked out from. `dayHours` (8 or more) is null when the day's pay is split equally. */
export type DailyShare = { hours: number | null; dayHours: number | null; orders: number; rate: number; /** The unused hours, charged to shop overhead. */ overhead: boolean }

export function dailyRateNote({ hours, dayHours, orders, rate, overhead }: DailyShare) {
  const day = `${formatMoney(rate)} a day`
  if (dayHours && hours !== null) return `${overhead ? "Unused hours: " : ""}${hours} of ${dayHours} hours · ${day}`
  if (orders <= 1) return `Full day · ${day}`
  return `Equal split between ${orders} orders, hours not set · ${day}`
}

const round = (n: number) => Math.round(n * 100 + 1e-7) / 100

/** One part of a mechanic's day: a repair order's share, or the unused hours charged to shop overhead. */
export type DayShare = { id: string; roNo: string; overhead: boolean; hours: number | null; amount: number; done: boolean }

/**
 * The pending amounts after one order's hours change, worked out as the database does (`sync_daily_rate`): completed shares keep
 * theirs; under 8 hours each order pays for its own and the rest is shop overhead, otherwise the pending orders split what is left.
 */
export function previewShares(shares: DayShare[], rate: number, id: string, hours: number) {
  const orders = shares.filter((s) => !s.overhead).map((s) => (s.id === id ? { ...s, hours } : s))
  const byHours = orders.every((s) => s.hours !== null)
  const dayHours = orders.reduce((sum, s) => sum + (s.hours ?? 0), 0)
  const fullDay = Math.max(8, dayHours)
  const pending = orders.filter((s) => !s.done)
  const left = round(rate - shares.filter((s) => s.done).reduce((sum, s) => sum + s.amount, 0))
  const weight = (s: DayShare) => (byHours ? (s.hours as number) : 1)
  const all = pending.reduce((sum, s) => sum + weight(s), 0)
  const own = (s: DayShare) => round((rate * (s.hours as number)) / fullDay)
  const split = !byHours || dayHours >= 8 || pending.reduce((sum, s) => sum + own(s), 0) > left
  let given = 0
  const next = new Map(
    pending.map((s, i) => {
      const share = !split ? own(s) : i === pending.length - 1 ? round(left - given) : round((left * weight(s)) / all)
      given = round(given + share)
      return [s.id, share]
    })
  )
  // The overhead part may appear, change or go; a completed one is fixed.
  const overhead = shares.find((s) => s.overhead && !s.done)
  const unused = Math.max(0, round(left - given))
  if (overhead) next.set(overhead.id, unused)
  return { amounts: next, newOverhead: !overhead && unused > 0 ? unused : null }
}
