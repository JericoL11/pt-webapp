import type { ReactNode } from "react"

/** Title row used at the top of every page: title, optional description, actions on the right. */
export function PageHeader({
  title,
  description,
  actions,
}: {
  title: string
  /** A sentence, or a sentence with a link in it (for example the repair order number on an expense). */
  description?: ReactNode
  actions?: ReactNode
}) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div className="space-y-1">
        <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
        {description ? <p className="text-sm text-muted-foreground">{description}</p> : null}
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
    </div>
  )
}
