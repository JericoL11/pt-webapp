import Link from "next/link"
import { cn } from "@/lib/utils"

export type RecordTab = { label: string; href: string; active: boolean }

/**
 * Tabs that live in the URL (for example ?tab=history), so Back and shared links work.
 * Used on record pages such as Edit | History.
 */
export function RecordTabs({ tabs }: { tabs: RecordTab[] }) {
  return (
    <nav aria-label="Record sections" className="flex gap-1 overflow-x-auto border-b">
      {tabs.map((tab) => (
        <Link
          key={tab.label}
          href={tab.href}
          aria-current={tab.active ? "page" : undefined}
          className={cn(
            "-mb-px shrink-0 border-b-2 px-3 py-2 text-sm font-medium whitespace-nowrap transition-colors",
            tab.active
              ? "border-primary text-foreground"
              : "border-transparent text-muted-foreground hover:text-foreground"
          )}
        >
          {tab.label}
        </Link>
      ))}
    </nav>
  )
}
