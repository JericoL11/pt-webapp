"use client"

import { useRouter } from "next/navigation"
import { useState, useTransition, type ReactNode } from "react"
import { createPortal } from "react-dom"
import { LoadingPill } from "@/components/layout/loading-pill"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"

/**
 * A modal whose open state lives in the URL (?edit=1, ?vehicle=new), so Back, reload and shared links work.
 * The page decides `open` from searchParams and links to the same page with the parameter to open it. Closing (the X, Escape,
 * a click outside) goes to `closeHref`, and the "Loading…" pill shows until the page behind has arrived, so the window never looks frozen. After a save, the form's success toast moves to `next`, which has no parameter, so it closes too.
 */
export function UrlDialog({
  open, closeHref, title, description, children,
}: {
  open: boolean; closeHref: string; title: string; description?: string; children: ReactNode
}) {
  const router = useRouter()
  const [closing, startClosing] = useTransition()
  // The page stops rendering the form the moment the address loses its `?…`, so keep the last content while the window fades out
  // (otherwise it would collapse to its header band during the exit animation). Radix removes it when the animation ends.
  const [last, setLast] = useState<ReactNode>(children)
  if (open && children !== last) setLast(children)
  return (
    <>
    {/* In the body, above the window's dimmed backdrop: a fixed element inside the window would be positioned against the window itself. */}
    {closing ? createPortal(<LoadingPill />, document.body) : null}
    <Dialog open={open} onOpenChange={(next) => { if (!next) startClosing(() => router.replace(closeHref, { scroll: false })) }}>
      <DialogContent className="max-h-[90svh] overflow-y-auto sm:max-w-2xl [&>[data-slot=dialog-close]]:text-sidebar-foreground [&>[data-slot=dialog-close]]:hover:bg-sidebar-accent [&>[data-slot=dialog-close]]:hover:text-sidebar-foreground">
        {/* Navy header band, the same color as the sidebar, running edge to edge across the top of the window. */}
        <DialogHeader className="-mx-4 -mt-4 rounded-t-xl border-b-2 border-sidebar-primary bg-sidebar p-4 pr-12 text-sidebar-foreground">
          <DialogTitle className="text-base font-semibold text-sidebar-accent-foreground">{title}</DialogTitle>
          {description ? <DialogDescription className="text-sidebar-foreground/70">{description}</DialogDescription> : <DialogDescription className="sr-only">{title}</DialogDescription>}
        </DialogHeader>
        {open ? children : last}
      </DialogContent>
    </Dialog>
    </>
  )
}
