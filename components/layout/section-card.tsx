import type { LucideIcon } from "lucide-react"
import type { ReactNode } from "react"
import { cn } from "@/lib/utils"

/**
 * One section of a form or a details page: a bordered card with a navy header band (the same color as the sidebar, table
 * header rows and windows), a small icon, the section title in white, and optional actions on the right ("Add vehicle").
 * A table inside the card gets a light header row (muted) instead of the navy one, so the page never stacks two navy bands. Buttons placed in `actions` sit on navy, so use
 * `variant="secondary"` or `"outline"` there. Works in Server and Client Components.
 */
export function SectionCard({
  title, icon: Icon, actions, children, className,
}: {
  title: string
  icon?: LucideIcon
  actions?: ReactNode
  children: ReactNode
  className?: string
}) {
  return (
    <section className={cn("overflow-hidden rounded-md border bg-card", className)}>
      <header className="flex min-h-12 flex-wrap items-center justify-between gap-2 bg-sidebar px-4 py-2 text-sidebar-accent-foreground">
        <h2 className="flex items-center gap-2 text-base font-semibold">
          {Icon ? <Icon className="size-4 shrink-0 text-sidebar-foreground" aria-hidden /> : null}
          {title}
        </h2>
        {actions ? <div className="flex items-center gap-2">{actions}</div> : null}
      </header>
      {/* A table inside the card gets a light header row: the card already has the navy band, so two navy bands would stack. */}
      <div className="space-y-4 p-4 [&_thead]:bg-muted [&_thead]:text-foreground [&_thead_th]:text-foreground">{children}</div>
    </section>
  )
}
