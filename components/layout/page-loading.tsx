"use client"

import { usePathname, useSearchParams } from "next/navigation"
import { useEffect, useState } from "react"
import { LoadingPill } from "./loading-pill"

/**
 * The "Loading…" pill from the click until the new page is on screen. The pill stays up while the new page's data loads too (`PageSkeleton` shows the same `LoadingPill`), so it never disappears early. Next keeps showing the old page until the new one is
 * ready, so without this a slow page looks frozen. It starts when an internal link to a different path is clicked and
 * stops when the address changes (or after 15 seconds, so it can never get stuck). "The address" includes the part after `?`, so
 * a link that only opens a window (`?payment=new`) or switches a tab (`?tab=history`) shows the pill too: the window or tab can take a
 * moment to arrive. A link inside `data-no-page-loading` (the Load more button, which shows its own "Loading…") is left alone.
 */
export function PageLoading() {
  const pathname = usePathname()
  const search = useSearchParams().toString()
  const address = `${pathname}?${search}`
  const [target, setTarget] = useState<string | null>(null)
  const [lastAddress, setLastAddress] = useState(address)

  // The new page arrived: reset while rendering (the pattern React recommends instead of an effect).
  if (lastAddress !== address) {
    setLastAddress(address)
    setTarget(null)
  }

  useEffect(() => {
    function onClick(event: MouseEvent) {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
      const link = (event.target as Element | null)?.closest?.("a")
      if (!link || (link.target && link.target !== "_self") || link.hasAttribute("download") || link.closest("[data-no-page-loading]")) return
      const url = new URL(link.href, window.location.href)
      if (url.origin !== window.location.origin) return
      // Same address (the tab that is already open): nothing will change, so there is nothing to wait for.
      if (url.pathname === window.location.pathname && url.search === window.location.search) return
      setTarget(url.pathname + url.search)
    }
    document.addEventListener("click", onClick, true)
    return () => document.removeEventListener("click", onClick, true)
  }, [])

  useEffect(() => {
    if (!target) return
    const timer = setTimeout(() => setTarget(null), 15000)
    return () => clearTimeout(timer)
  }, [target])

  return target ? <LoadingPill /> : null
}
