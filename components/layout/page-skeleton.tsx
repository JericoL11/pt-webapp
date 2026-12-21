import { Skeleton } from "@/components/ui/skeleton"
import { LoadingPill } from "./loading-pill"

/**
 * What a page shows while its data loads: the shape of the content, and the same "Loading…" pill that showed while the link
 * was followed. Next changes the address as soon as this appears, so without the pill the spinner would vanish while the
 * data is still coming.
 */
export function PageSkeleton() {
  return (
    <div className="space-y-6" aria-busy="true">
      <LoadingPill />
      <div className="space-y-2">
        <Skeleton className="h-8 w-56" />
        <Skeleton className="h-4 w-80" />
      </div>
      <Skeleton className="h-9 w-full max-w-xl" />
      <Skeleton className="h-64 w-full" />
    </div>
  )
}
