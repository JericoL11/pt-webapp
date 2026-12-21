import { Truck } from "lucide-react"
import { Spinner } from "@/components/ui/spinner"

/**
 * The one full-screen loading page: signing in, opening the app, or reloading it. Signing in and the signed-in shell show this
 * same picture in the same place, so going from one to the other looks like a single page that never changes.
 */
export function FullScreenLoading() {
  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed inset-0 z-50 flex flex-col items-center justify-center gap-4 bg-sidebar"
    >
      <div className="flex items-center gap-3">
        <div className="flex size-10 items-center justify-center rounded-md bg-sidebar-primary text-sidebar-primary-foreground">
          <Truck className="size-5" />
        </div>
        <div className="leading-tight">
          <p className="text-base font-semibold text-white">PT Cebu Service</p>
          <p className="text-xs text-sidebar-foreground/70">Fleet &amp; repair</p>
        </div>
      </div>
      <Spinner className="size-8 text-sidebar-primary" />
      <p className="text-sm text-sidebar-foreground/80">Loading your workspace…</p>
    </div>
  )
}
