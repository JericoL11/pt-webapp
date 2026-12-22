"use client"

import Link from "next/link"
import { useEffect, useRef, useTransition } from "react"
import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import { Spinner } from "@/components/ui/spinner"

/**
 * Lazy loading for lists: the page first shows one batch of rows, and this asks for the next
 * batch when the person scrolls to the bottom (or presses Load more). It does this by moving
 * to `nextHref` (the same page with a larger ?limit=), so the layout and the sidebar stay put,
 * the rows already on screen stay until the new ones arrive, and the address can be shared.
 */
export function LoadMore({ shown, total, nextHref }: { shown: number; total: number; nextHref: string }) {
  const router = useRouter()
  const [pending, startTransition] = useTransition()
  const sentinel = useRef<HTMLDivElement>(null)
  const hasMore = shown < total

  useEffect(() => {
    const el = sentinel.current
    if (!hasMore || !el) return
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) startTransition(() => router.replace(nextHref, { scroll: false }))
      },
      { rootMargin: "200px" }
    )
    observer.observe(el)
    return () => observer.disconnect()
  }, [hasMore, nextHref, router])

  return (
    <div ref={sentinel} className="flex flex-col items-center gap-2 py-2" aria-live="polite">
      <p className="text-sm text-muted-foreground">
        {hasMore ? `Showing ${shown} of ${total}` : `${total} ${total === 1 ? "record" : "records"}`}
      </p>
      {hasMore ? (
        <Button asChild variant="outline" size="sm" aria-busy={pending} data-no-page-loading>
          <Link href={nextHref} replace scroll={false}>
            {pending ? <Spinner /> : null}
            {pending ? "Loading…" : "Load more"}
          </Link>
        </Button>
      ) : null}
    </div>
  )
}
