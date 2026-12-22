import type { ReactNode } from "react"
import { cn } from "@/lib/utils"

/**
 * The one grid every row of cards sits in (`StatTile`s of the Dashboard and Reports, the `StatusCards` of a list): two columns on a phone,
 * then as many equal columns as fit (each at least 12rem wide) with a 12px gap. So a card is the same width on every page, and a row of
 * three or four never stretches to fill the line. Do not build a card row with a hand-written `grid`.
 */
export function StatGrid({
  as: Tag = "div", className, children, ...props
}: { as?: "div" | "nav"; className?: string; children: ReactNode } & React.HTMLAttributes<HTMLElement>) {
  return (
    <Tag className={cn("grid grid-cols-2 gap-3 md:grid-cols-[repeat(auto-fill,minmax(12rem,1fr))]", className)} {...props}>
      {children}
    </Tag>
  )
}
