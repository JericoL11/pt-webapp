import { Spinner } from "@/components/ui/spinner"

/**
 * The one "Loading…" indicator inside the app. It is fixed in the page, so the pill shown while a link is followed
 * (`PageLoading`) and the pill shown while the new page's data loads (`PageSkeleton`) are the same thing in the same
 * place: the wait looks like one continuous spinner instead of one that disappears early.
 */
export function LoadingPill() {
  return (
    <div
      role="status"
      aria-live="polite"
      className="pointer-events-none fixed top-20 left-1/2 z-[60] flex -translate-x-1/2 items-center gap-2 rounded-full border bg-card px-4 py-2 text-sm text-foreground shadow-md md:left-[calc(50%+8rem)]"
    >
      <Spinner className="size-5 text-primary" />
      Loading…
    </div>
  )
}
