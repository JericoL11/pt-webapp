/**
 * "▲ 12.4% from before": how a number changed from the one before it (the previous period, last month). The arrow and the sign carry the meaning, so
 * it never relies on color alone; green is a good change and red a bad one (`lowerIsBetter` for a cost). Meant for the hint line of a `StatTile`, so it
 * stays on one line.
 */
export function TrendChange({ now, before, lowerIsBetter, since = "from before" }: { now: number; before: number; lowerIsBetter?: boolean; since?: string }) {
  if (before === 0) return <span>No earlier data</span>
  const change = ((now - before) / Math.abs(before)) * 100
  if (Math.abs(change) < 0.05) return <span>No change {since}</span>
  const good = lowerIsBetter ? change < 0 : change > 0
  return (
    <span className={good ? "text-status-completed-foreground" : "text-status-cancelled-foreground"}>
      {change > 0 ? "▲" : "▼"} {Math.abs(change).toFixed(1)}% <span className="text-muted-foreground">{since}</span>
    </span>
  )
}
