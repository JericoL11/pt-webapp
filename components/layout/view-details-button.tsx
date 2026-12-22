import Link from "next/link"
import { Eye } from "lucide-react"
import { IconTooltip } from "@/components/layout/icon-tooltip"
import { Button } from "@/components/ui/button"

/**
 * The "View details" icon in a table row's Action column: it opens the record's own details page. Always the first icon of the
 * column. `name` says which record it is for, so a screen reader hears "View details of RO-0012".
 */
export function ViewDetailsButton({ href, name }: { href: string; name: string }) {
  return (
    <IconTooltip label="View details">
      <Button asChild variant="ghost" size="icon-sm" aria-label={`View details of ${name}`}>
        <Link href={href}><Eye /></Link>
      </Button>
    </IconTooltip>
  )
}
