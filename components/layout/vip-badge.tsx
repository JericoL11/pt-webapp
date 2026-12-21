import { Badge } from "@/components/ui/badge"

/** The "★ VIP" badge shown next to a VIP customer everywhere. Always has the word, never color alone. */
export function VipBadge() {
  return (
    <Badge variant="outline" className="border-yellow-500 bg-yellow-50 text-yellow-800">
      ★ VIP
    </Badge>
  )
}
