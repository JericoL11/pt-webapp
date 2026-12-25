"use client"

import { useSyncExternalStore } from "react"
import {
  BarController, BarElement, CategoryScale, Chart as ChartJS, Legend, LinearScale, LineController, LineElement, PointElement, Tooltip,
  type ChartData, type ChartOptions,
} from "chart.js"
import { Chart } from "react-chartjs-2"
import { formatMoney } from "@/lib/format"
import { cn } from "@/lib/utils"

// Register only the parts used (tree-shaking), once for every chart in the app.
ChartJS.register(BarController, LineController, BarElement, LineElement, PointElement, CategoryScale, LinearScale, Tooltip, Legend)

/** The chart colors of the theme (`--chart-1` … `--chart-5`: navy, amber, blue, green, grey). Never a hex in a caller. */
export type ChartColor = "chart-1" | "chart-2" | "chart-3" | "chart-4" | "chart-5"

export type ChartSeries = {
  label: string
  values: number[]
  color: ChartColor
  /** Bars by default; a line is for a trend over time. */
  kind?: "bar" | "line"
}

/** A short money label for an axis: ₱1.2M, ₱350K. Tooltips use the full formatMoney(). */
const COMPACT = new Intl.NumberFormat("en-PH", { style: "currency", currency: "PHP", notation: "compact", maximumFractionDigits: 1 })

type Theme = { colors: Record<ChartColor, string>; family: string; text: string; grid: string }
let cachedTheme: Theme | null = null

/** The theme's chart colors and fonts, read once in the browser; null while rendering on the server. */
function readTheme(): Theme | null {
  if (typeof document === "undefined") return null
  if (!cachedTheme) {
    const root = getComputedStyle(document.documentElement)
    const read = (name: string) => root.getPropertyValue(name).trim()
    cachedTheme = {
      colors: { "chart-1": read("--chart-1"), "chart-2": read("--chart-2"), "chart-3": read("--chart-3"), "chart-4": read("--chart-4"), "chart-5": read("--chart-5") },
      family: getComputedStyle(document.body).fontFamily,
      text: read("--muted-foreground"),
      grid: read("--border"),
    }
  }
  return cachedTheme
}
const subscribeNothing = () => () => {}

/**
 * The one chart of the app (Chart.js through react-chartjs-2): same fonts, colors, tooltips and legend everywhere.
 * Client Component because Chart.js draws on a <canvas>; the page loads the numbers and passes them in, the chart never fetches.
 * The canvas is invisible to screen readers, so `ariaLabel` states the point of the chart and the caller shows the same numbers
 * as a table beside or below it.
 */
export function ReportChart({
  labels, series, ariaLabel, money = true, className,
}: {
  labels: string[]
  series: ChartSeries[]
  /** What the chart shows, in a sentence: "Quotation and profit by month, Jan–Dec 2026". */
  ariaLabel: string
  /** Values are pesos: axis and tooltip use the money format. Off for plain counts. */
  money?: boolean
  /** The wrapper has a fixed height so the chart fits a 390px phone: h-64 by default. */
  className?: string
}) {
  // Colors come from the theme tokens, read in the browser (a canvas cannot use a CSS variable directly).
  const theme = useSyncExternalStore(subscribeNothing, readTheme, () => null)

  if (!theme) return <div className={cn("h-64 w-full animate-pulse rounded-md bg-muted", className)} aria-hidden />

  const data: ChartData<"bar" | "line"> = {
    labels,
    datasets: series.map((s) => ({
      type: s.kind === "line" ? ("line" as const) : ("bar" as const),
      label: s.label,
      data: s.values,
      backgroundColor: theme.colors[s.color],
      borderColor: theme.colors[s.color],
      ...(s.kind === "line"
        ? { borderWidth: 2, pointRadius: 3, pointBackgroundColor: theme.colors[s.color], tension: 0 }
        : { borderRadius: 4, maxBarThickness: 28, borderSkipped: "bottom" as const }),
    })) as ChartData<"bar" | "line">["datasets"],
  }

  const options: ChartOptions<"bar" | "line"> = {
    responsive: true,
    maintainAspectRatio: false,
    interaction: { mode: "index", intersect: false },
    font: { family: theme.family, size: 12 },
    color: theme.text,
    plugins: {
      legend: { display: series.length > 1, position: "bottom", labels: { usePointStyle: true, boxWidth: 8, color: theme.text } },
      tooltip: {
        callbacks: { label: (ctx) => `${ctx.dataset.label}: ${money ? formatMoney(Number(ctx.parsed.y)) : Number(ctx.parsed.y).toLocaleString("en-PH")}` },
      },
    },
    scales: {
      x: { grid: { display: false }, ticks: { color: theme.text } },
      y: {
        beginAtZero: true,
        grid: { color: theme.grid },
        border: { display: false },
        ticks: { color: theme.text, precision: 0, callback: (v) => (money ? COMPACT.format(Number(v)) : Number(v).toLocaleString("en-PH")) },
      },
    },
  }

  return (
    <div className={cn("h-64 w-full", className)}>
      <Chart type="bar" data={data} options={options} role="img" aria-label={ariaLabel} />
    </div>
  )
}
