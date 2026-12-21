"use client"

import { usePathname } from "next/navigation"
import { useEffect, useState } from "react"
import { LoadingPill } from "./loading-pill"

/**
 * The "Loading…" pill from the click until the new page is on screen. The pill stays up while the new page's data loads too (`PageSkeleton` shows the same `LoadingPill`), so it never disappears early. Next keeps showing the old page until the new one is
 * ready, so without this a slow page looks frozen. It starts when an internal link to a different path is clicked and
 * stops when the path changes (or after 15 seconds, so it can never get stuck).
 */
export function PageLoading() {
  const pathname = usePathname()
  const [target, setTarget] = useState<string | null>(null)
  const [lastPath, setLastPath] = useState(pathname)

  // The new page arrived: reset while rendering (the pattern React recommends instead of an effect).
  if (lastPath !== pathname) {
    setLastPath(pathname)
    setTarget(null)
  }

  useEffect(() => {
    function onClick(event: MouseEvent) {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
      const link = (event.target as Element | null)?.closest?.("a")
      if (!link || (link.target && link.target !== "_self") || link.hasAttribute("download")) return
      const url = new URL(link.href, window.location.href)
      if (url.origin !== window.location.origin || url.pathname === window.location.pathname) return
      setTarget(url.pathname)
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
