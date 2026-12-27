import type { ReactNode } from "react"
import Link from "next/link"
import { HelpInfo } from "@/components/layout/help-info"
import { cn } from "@/lib/utils"

/**
 * One headline number: a small navy label, the value in large type and an optional grey line under it. With `href` the
 * whole tile is a link (the Dashboard tiles open the page behind the number). `negative` turns the value red (a loss).
 */
export function StatTile({
  label, help, value, hint, negative, href, onClick, active, outline,
}: {
  label: string
  /** What the figure means, behind a "?" beside the label. Only on a tile that is not a link or button. */
  help?: ReactNode
  value: string
  hint?: ReactNode
  negative?: boolean
  href?: string
  /** Instead of `href`: the tile is a button (the status cards of a list table, which filter in the browser). */
  onClick?: () => void
  /** The tile is the filter currently applied (StatusCards): a navy ring, and `aria-current` for screen readers. */
  active?: boolean
  /** Border, ring and background classes of the tile (a status color), for StatusCards. Without it the tile is white with a navy active ring. */
  outline?: string
}) {
  const body = (
    <>
      <p className="text-sm font-semibold text-primary">
        {label}
        {help ? <HelpInfo label={`What ${label.toLowerCase()} means`}>{help}</HelpInfo> : null}
      </p>
      <p className={cn("mt-1 text-2xl font-semibold tabular-nums tracking-tight", negative && "text-destructive")}>{value}</p>
      {hint ? <p className="mt-1 text-sm text-muted-foreground">{hint}</p> : null}
    </>
  )
  // The active tile gets a fuller outline (border plus a 1px ring) in its own color; without `outline` it is navy. `outline` comes last so it wins.
  const box = cn("block min-h-28 rounded-md border bg-card p-4", active && "border-primary ring-1 ring-primary", outline)
  if (onClick) {
    return (
      <button type="button" onClick={onClick} aria-pressed={active ? "true" : "false"} className={cn(box, "w-full text-left transition-colors", outline ? "hover:shadow-sm" : "hover:border-primary/40 hover:bg-primary/5")}>{body}</button>
    )
  }
  return href ? (
    <Link href={href} aria-current={active ? "true" : undefined} className={cn(box, "transition-colors", outline ? "hover:shadow-sm" : "hover:border-primary/40 hover:bg-primary/5")}>{body}</Link>
  ) : (
    <div className={box}>{body}</div>
  )
}
