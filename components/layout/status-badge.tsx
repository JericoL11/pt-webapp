import { Badge } from "@/components/ui/badge"
import type { Database } from "@/lib/supabase/database.types"
import { cn } from "@/lib/utils"

type Enums = Database["public"]["Enums"]

/** Every status the app shows: the workflow and payment values from the database, plus warranty, expenses pending, active/inactive and a customer's main contact. */
export type Status = Enums["workflow_status"] | Enums["payment_status"] | "warranty" | "expenses-pending" | "active" | "inactive" | "main-contact" | "in-testing" | "live"

const STATUSES: Record<Status, { label: string; className: string }> = {
  pending: { label: "Pending", className: "bg-status-pending text-status-pending-foreground" },
  completed: { label: "Completed", className: "bg-status-completed text-status-completed-foreground" },
  cancelled: { label: "Cancelled", className: "bg-status-cancelled text-status-cancelled-foreground" },
  paid: { label: "Paid", className: "bg-status-completed text-status-completed-foreground" },
  partial: { label: "Partial", className: "bg-status-partial text-status-partial-foreground" },
  unpaid: { label: "Unpaid", className: "bg-status-cancelled text-status-cancelled-foreground" },
  warranty: { label: "Warranty", className: "bg-status-warranty text-status-warranty-foreground" },
  "expenses-pending": { label: "Expenses pending", className: "bg-status-pending text-status-pending-foreground" },
  active: { label: "Active", className: "bg-status-completed text-status-completed-foreground" },
  inactive: { label: "Inactive", className: "bg-muted text-muted-foreground" },
  "in-testing": { label: "In testing", className: "bg-status-pending text-status-pending-foreground" },
  live: { label: "Live", className: "bg-status-completed text-status-completed-foreground" },
  "main-contact": { label: "Main contact", className: "bg-status-warranty text-status-warranty-foreground" },
}

/**
 * The one badge for a status, with the same colors as the Excel exports. It always shows the word, never color alone.
 * Use it instead of coloring a Badge by hand. `label` replaces the word where a screen needs another one.
 */
export function StatusBadge({ status, label }: { status: Status; label?: string }) {
  const s = STATUSES[status]
  return (
    <Badge variant="outline" className={cn("border-transparent", s.className)}>
      {label ?? s.label}
    </Badge>
  )
}
