import { StatGrid } from "@/components/layout/stat-grid"
import { StatTile } from "@/components/layout/stat-tile"
import { listHref } from "@/lib/search-params"

/**
 * The look of each card, in the same colors as `StatusBadge`: a light fill (the pale status token) and a thin outline in the strong
 * "-foreground" token of the status. The outline is softened (40%) so it stays a hairline; the current card gets the full-strength line
 * plus a 1px ring. The word and the number stay in the normal text colors. Class names are written out in full so Tailwind finds them;
 * a value not listed keeps the plain white card.
 */
type Tone = { rest: string; on: string }
const tone = (fill: string, rest: string, on: string): Tone => ({ rest: `${fill} ${rest}`, on: `${fill} ${on}` })
const GREEN = tone("bg-status-completed", "border-status-completed-foreground/40", "border-status-completed-foreground ring-status-completed-foreground")
const RED = tone("bg-status-cancelled", "border-status-cancelled-foreground/40", "border-status-cancelled-foreground ring-status-cancelled-foreground")
const GREY = tone("bg-muted", "border-muted-foreground/40", "border-muted-foreground ring-muted-foreground")
const TONES: Record<string, Tone> = {
  all: tone("bg-primary/5", "border-primary/40", "border-primary ring-primary"),
  pending: tone("bg-status-pending", "border-status-pending-foreground/40", "border-status-pending-foreground ring-status-pending-foreground"),
  completed: GREEN,
  paid: GREEN,
  active: GREEN,
  cancelled: RED,
  unpaid: RED,
  live: GREEN,
  "in-testing": tone("bg-status-pending", "border-status-pending-foreground/40", "border-status-pending-foreground ring-status-pending-foreground"),
  partial: tone("bg-status-partial", "border-status-partial-foreground/40", "border-status-partial-foreground ring-status-partial-foreground"),
  warranty: tone("bg-status-warranty", "border-status-warranty-foreground/40", "border-status-warranty-foreground ring-status-warranty-foreground"),
  inactive: GREY,
  regular: GREY,
  vip: tone("bg-vip", "border-yellow-500/40", "border-yellow-500 ring-yellow-500"),
  // Transaction logs: what happened to a record.
  create: GREEN,
  update: tone("bg-status-warranty", "border-status-warranty-foreground/40", "border-status-warranty-foreground ring-status-warranty-foreground"),
  status_change: tone("bg-status-pending", "border-status-pending-foreground/40", "border-status-pending-foreground ring-status-pending-foreground"),
  delete: RED,
  // Login requests and Employees: what kind of employee.
  office: tone("bg-status-warranty", "border-status-warranty-foreground/40", "border-status-warranty-foreground ring-status-warranty-foreground"),
  field: tone("bg-status-pending", "border-status-pending-foreground/40", "border-status-pending-foreground ring-status-pending-foreground"),
}
const outline = (value: string, active: boolean) => (active ? TONES[value]?.on : TONES[value]?.rest)

/**
 * The cards above a list that count its rows by status (Pending 5, Completed 12, Cancelled 1) next to an "All" card. They follow the
 * list's other filters: the query counts the rows that match the search and every filter EXCEPT the one the cards stand for, so the
 * numbers change when the person searches or narrows the list, and they always add up to the "All" card. Each card is a link that
 * applies its status (the other filters stay, `limit` starts over); each card has a light fill and a thin outline in its status color, the card of the
 * current status has a fuller outline, and "All" (navy) clears it.
 * Put it inside `ListFilters`, above the table, so it fades with the rows while loading. The cards REPLACE the status dropdown: the page has no
 * status `SelectField`, but keeps the current status in a hidden input (`<input type="hidden" name="status" value={status ?? ""} />`) in
 * the filter bar, so pressing Search keeps it (an empty value is left out of the address).
 *
 *   <StatusCards path="/repair-orders" params={{ q, status, payment }} active={status}
 *     options={[{ value: "pending", label: "Pending" }, ...]} counts={result.counts} />
 */
export function StatusCards({
  path, params, param = "status", active, options, counts, allLabel = "All", onSelect,
}: {
  /** With `path` and `params` each card is a link (server filters, Transaction logs). */
  path?: string
  /** Every filter of the page as it is now (empty ones are left out of the links), including the one the cards stand for. */
  params?: Record<string, string | undefined>
  /** The search parameter the cards set: "status" by default ("vip" on Customers). */
  param?: string
  active?: string
  options: readonly { value: string; label: string }[]
  /** Rows per value, from the query (`countBy`); a value with no rows counts 0. */
  counts: Record<string, number>
  allLabel?: string
  /** Instead of links: each card is a button that calls this with its value ("" for All). `DataTableList` uses it to filter in the browser. */
  onSelect?: (value: string) => void
}) {
  const total = options.reduce((sum, o) => sum + (counts[o.value] ?? 0), 0)
  const target = (value: string) =>
    onSelect ? { onClick: () => onSelect(value) } : { href: listHref(path ?? "", { ...params, [param]: value || undefined }) }
  return (
    <StatGrid as="nav" aria-label="Filter by status">
      <StatTile label={allLabel} value={String(total)} {...target("")} active={!active} outline={outline("all", !active)} />
      {options.map((o) => (
        <StatTile key={o.value} label={o.label} value={String(counts[o.value] ?? 0)} {...target(o.value)} active={active === o.value} outline={outline(o.value, active === o.value)} />
      ))}
    </StatGrid>
  )
}
