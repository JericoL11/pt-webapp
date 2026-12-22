import { Badge } from "@/components/ui/badge"

/** The "★ VIP" badge shown next to a VIP customer everywhere. Always has the word, never color alone. */
export function VipBadge() {
  return (
    <Badge variant="outline" className="border-yellow-500 bg-yellow-50 text-yellow-800">
      ★ VIP
    </Badge>
  )
}

/**
 * The same "★" as the VIP badge, on its own, for dropdown rows where the full badge is too big (the customer choice on a repair
 * order). Same glyph and yellow as `VipBadge`; a hidden "VIP" is read out for screen readers, and searching "vip" finds these rows.
 */
export function VipStar() {
  return (
    <>
      <span aria-hidden className="shrink-0 text-yellow-800">★</span>
      <span className="sr-only">VIP</span>
    </>
  )
}
