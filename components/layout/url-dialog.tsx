"use client"

import { usePathname, useSearchParams } from "next/navigation"
import { useEffect, useRef, useState, type ReactNode } from "react"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"

/** Path and query in one comparable string: parameter order and `#…` do not matter. */
function addressKey(pathname: string, search: string) {
  const params = new URLSearchParams(search)
  params.sort()
  return `${pathname}?${params}`
}

/**
 * A modal whose open state lives in the URL (?edit=1, ?vehicle=new), so Back, reload and shared links work.
 * The page decides `open` from searchParams and links to the same page with the parameter to open it.
 * Closing (the X, Escape, a click outside, or any link to `closeHref` inside, like Cancel) only rewrites the address in the browser,
 * so the window goes at once and the server is not asked for the page again: what is behind it stays as it was until the next
 * navigation or save. After a save, the form's success toast moves to `next`, which has no parameter, so it closes too.
 */
export function UrlDialog({
  open, closeHref, title, description, children,
}: {
  open: boolean; closeHref: string; title: string; description?: string; children: ReactNode
}) {
  const pathname = usePathname()
  const search = useSearchParams().toString()
  const target = new URL(closeHref, "http://local")
  const closedKey = addressKey(target.pathname, target.search)
  // `open` is what the server last rendered; after closing, only the browser's address knows the window is gone.
  const shown = open && addressKey(pathname, search) !== closedKey
  const content = useRef<HTMLDivElement>(null)

  function close() {
    window.history.replaceState(null, "", closeHref)
  }

  // A link to `closeHref` inside the window closes it the same way. It listens on `window` in the capture phase so that it runs
  // before the link itself and the "Loading…" pill, which both leave a prevented click alone.
  useEffect(() => {
    if (!shown) return
    function onClick(event: MouseEvent) {
      if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
      const link = (event.target as Element | null)?.closest?.("a")
      if (!link || !content.current?.contains(link)) return
      const url = new URL(link.href, window.location.href)
      if (url.origin !== window.location.origin || addressKey(url.pathname, url.search) !== closedKey) return
      event.preventDefault()
      window.history.replaceState(null, "", closeHref)
    }
    window.addEventListener("click", onClick, true)
    return () => window.removeEventListener("click", onClick, true)
  }, [shown, closeHref, closedKey])

  // The page stops rendering the form the moment the address loses its `?…`, so keep the last content while the window fades out
  // (otherwise it would collapse to its header band during the exit animation). Radix removes it when the animation ends.
  const [last, setLast] = useState<ReactNode>(children)
  if (shown && children !== last) setLast(children)
  return (
    <Dialog open={shown} onOpenChange={(next) => { if (!next) close() }}>
      <DialogContent ref={content} className="max-h-[90svh] overflow-y-auto sm:max-w-2xl [&>[data-slot=dialog-close]]:text-sidebar-foreground [&>[data-slot=dialog-close]]:hover:bg-sidebar-accent [&>[data-slot=dialog-close]]:hover:text-sidebar-foreground">
        {/* Navy header band, the same color as the sidebar, running edge to edge across the top of the window. */}
        <DialogHeader className="-mx-4 -mt-4 rounded-t-xl border-b-2 border-sidebar-primary bg-sidebar p-4 pr-12 text-sidebar-foreground">
          <DialogTitle className="text-base font-semibold text-sidebar-accent-foreground">{title}</DialogTitle>
          {description ? <DialogDescription className="text-sidebar-foreground/70">{description}</DialogDescription> : <DialogDescription className="sr-only">{title}</DialogDescription>}
        </DialogHeader>
        {shown ? children : last}
      </DialogContent>
    </Dialog>
  )
}
