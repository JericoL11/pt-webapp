import type { ReactNode } from "react"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"

/** How long the pointer rests on the icon before the title shows. */
const TOOLTIP_DELAY_MS = 500

/**
 * A short title that shows, after a half-second pause, when you hover or focus an icon-only button ("Edit", "Delete"). Wrap the button (or the trigger
 * that wraps it). The button still needs its own `aria-label`, because a tooltip does not exist on a phone: never rely on
 * it alone. The title sits above the icon and ignores the pointer, so it never covers or blocks the icon next to it.
 */
export function IconTooltip({ label, children }: { label: string; children: ReactNode }) {
  return (
    <Tooltip delayDuration={TOOLTIP_DELAY_MS} disableHoverableContent>
      <TooltipTrigger asChild>{children}</TooltipTrigger>
      <TooltipContent side="top" sideOffset={8} className="pointer-events-none">{label}</TooltipContent>
    </Tooltip>
  )
}
