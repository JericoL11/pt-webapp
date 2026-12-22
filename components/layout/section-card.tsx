import type { LucideIcon } from "lucide-react"
import type { ReactNode } from "react"
import { cn } from "@/lib/utils"

/**
 * One section of a form or a details page: a bordered card with a navy header band (the same color as the sidebar, table
 * header rows and windows), a small icon, the section title in white, and optional actions on the right ("Add vehicle").
 * A table inside the card gets a light header row (muted) instead of the navy one, so the page never stacks two navy bands. Buttons placed in `actions` sit on navy, so use
 * `variant="secondary"` or `"outline"` there. Works in Server and Client Components.
 * Inside a window (`UrlDialog`, shadcn `Dialog`) the window already has the navy header, so the section drops its navy band and card
 * border and shows only a plain title above its fields, like the Add task window.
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
    <section className={cn("overflow-hidden rounded-md border bg-card in-data-[slot=dialog-content]:overflow-visible in-data-[slot=dialog-content]:rounded-none in-data-[slot=dialog-content]:border-0 in-data-[slot=dialog-content]:bg-transparent", className)}>
      <header className="flex min-h-12 flex-wrap items-center justify-between gap-2 bg-sidebar px-4 py-2 text-sidebar-accent-foreground in-data-[slot=dialog-content]:min-h-0 in-data-[slot=dialog-content]:bg-transparent in-data-[slot=dialog-content]:p-0 in-data-[slot=dialog-content]:text-primary">
        <h2 className="flex items-center gap-2 text-base font-semibold">
          {Icon ? <Icon className="size-4 shrink-0 text-sidebar-foreground in-data-[slot=dialog-content]:text-primary" aria-hidden /> : null}
          {title}
        </h2>
        {actions ? <div className="flex items-center gap-2">{actions}</div> : null}
      </header>
      {/* A table inside the card gets a light header row: the card already has the navy band, so two navy bands would stack. */}
      <div className="space-y-4 p-4 in-data-[slot=dialog-content]:px-0 in-data-[slot=dialog-content]:pb-0 in-data-[slot=dialog-content]:pt-3 [&_thead]:bg-muted [&_thead]:text-foreground [&_thead_th]:text-foreground">{children}</div>
    </section>
  )
}
