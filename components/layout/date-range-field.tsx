"use client"

import { useEffect, useRef } from "react"
import { endOfMonth, format, parse, startOfMonth } from "date-fns"
import { CalendarRange } from "lucide-react"
import "daterangepicker/daterangepicker.css"

const fromMonth = (m: string) => parse(`${m}-01`, "yyyy-MM-dd", new Date())
const monthOf = (d: Date) => format(d, "yyyy-MM")
const labelOf = (from: string, to: string) =>
  from === to ? format(fromMonth(from), "MMM yyyy") : `${format(fromMonth(from), "MMM yyyy")} – ${format(fromMonth(to), "MMM yyyy")}`

export type DateRangePreset = { label: string; from: string; to: string }

const fromDay = (d: string) => parse(d, "yyyy-MM-dd", new Date())
const dayOf = (d: Date) => format(d, "yyyy-MM-dd")
const dayLabel = (from: string, to: string) => {
  if (!from || !to) return "All dates"
  const one = (d: string) => format(fromDay(d), "MMM d, yyyy")
  return from === to ? one(from) : `${one(from)} – ${one(to)}`
}

/**
 * The date-range picker of a filter bar: the `daterangepicker` package (npm, v4: no jQuery or Moment) with a list of quick ranges on the left,
 * a two-month calendar and Cancel / Apply. Pressing Apply (or choosing a quick range) sends the form at once, so the page changes without a
 * separate Show button. Reports count whole months, so any day stands for its month and the choice is snapped to whole months; the field
 * shows "Oct 2026 – Dec 2026". It posts two hidden inputs, `fromName` and `toName`, each a month ("2026-10"). `min` and `max` are the first and
 * last month that can be chosen; `presets` are the quick ranges (months). The page gives it a `key` of its current range, so it starts over
 * after the page moves. It is styled with the design tokens in `app/globals.css` (search "daterangepicker"). The popup belongs to the
 * package, so it is not a Radix popover: keep its text short and its use to this one component.
 */
export function DateRangeField({
  fromName, toName, from, to, min, max, presets, unit = "month", "aria-label": ariaLabel = "Date range",
}: {
  /** "month" (Reports) snaps to whole months and posts months; "day" posts ISO dates, and `from` and `to` may be empty ("All dates"). */
  unit?: "month" | "day"
  fromName: string
  toName: string
  /** The range now, as months ("2026-10"). */
  from: string
  to: string
  min: string
  max: string
  presets: readonly DateRangePreset[]
  "aria-label"?: string
}) {
  const input = useRef<HTMLInputElement>(null)
  const fromInput = useRef<HTMLInputElement>(null)
  const toInput = useRef<HTMLInputElement>(null)
  // The presets as text, so the picker is only rebuilt when they really change (the page builds a new array on every render).
  const presetKey = JSON.stringify(presets)
  const byDay = unit === "day"
  const label = byDay ? dayLabel(from, to) : labelOf(from, to)

  useEffect(() => {
    let picker: { remove(): void } | undefined
    let cancelled = false
    // Loaded in the browser only: the package reads `document`.
    import("daterangepicker").then(({ default: DateRangePicker }) => {
      const el = input.current
      if (cancelled || !el) return
      const first = (v: string) => (byDay ? fromDay(v) : startOfMonth(fromMonth(v)))
      const final = (v: string) => (byDay ? fromDay(v) : endOfMonth(fromMonth(v)))
      const ranges = Object.fromEntries(
        (JSON.parse(presetKey) as DateRangePreset[]).map((p) => [p.label, [first(p.from), final(p.to)]])
      ) as Record<string, [Date, Date]>
      // The package calls back only when the dates differ from where it started. An empty range starts on today, so choosing "Today"
      // would be ignored: an empty range listens for Apply (and quick ranges, which apply) instead.
      const empty = !from
      const field = el
      const instance = new DateRangePicker(
        el,
        {
          startDate: from ? first(from) : new Date(),
          endDate: to ? final(to) : new Date(),
          minDate: first(min),
          maxDate: final(max),
          maxSpan: { months: 36 },
          ranges,
          alwaysShowCalendars: true,
          showDropdowns: true,
          autoUpdateInput: false,
          opens: "right",
          locale: { format: "MMM D, YYYY", applyLabel: "Apply", cancelLabel: "Cancel", customRangeLabel: "Custom range" },
          applyButtonClasses: "btn-primary",
          cancelButtonClasses: "btn-default",
        },
        (start, end) => {
          if (!empty) send(start, end)
        }
      )
      function send(start: typeof instance.startDate, end: typeof instance.endDate) {
        // In months: Mar 14 – Apr 15 means March through April.
        const begin = byDay ? start.toDate() : startOfMonth(start.toDate())
        if (!end) return
        const last = byDay ? end.toDate() : endOfMonth(end.toDate())
        instance.setStartDate(begin)
        instance.setEndDate(last)
        if (!fromInput.current || !toInput.current) return
        const value = byDay ? dayOf : monthOf
        fromInput.current.value = value(begin)
        toInput.current.value = value(last)
        field.value = (byDay ? dayLabel : labelOf)(value(begin), value(last))
        // Send the filter bar now, so the page follows the choice.
        field.form?.requestSubmit()
      }
      if (empty) field.addEventListener("apply.daterangepicker", () => send(instance.startDate, instance.endDate))
      picker = instance
    })
    return () => {
      cancelled = true
      picker?.remove()
    }
  }, [from, to, min, max, presetKey, byDay])

  return (
    <div className="relative w-56">
      <input ref={fromInput} type="hidden" name={fromName} defaultValue={from} />
      <input ref={toInput} type="hidden" name={toName} defaultValue={to} />
      {/* Not named, so it is not sent; the package opens its popup from it. */}
      <input
        ref={input}
        type="text"
        readOnly
        aria-label={`${ariaLabel}: ${label}`}
        aria-haspopup="dialog"
        defaultValue={label}
        className="h-8 w-full cursor-pointer rounded-lg border border-input bg-transparent px-2.5 pr-9 text-sm outline-none transition-colors focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
      />
      <CalendarRange className="pointer-events-none absolute top-1/2 right-2.5 size-4 -translate-y-1/2 opacity-50" aria-hidden />
    </div>
  )
}
