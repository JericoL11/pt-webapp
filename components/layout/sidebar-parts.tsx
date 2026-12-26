import Link from "next/link"
import { Truck } from "lucide-react"
import { SidebarMenu, SidebarMenuButton, SidebarMenuItem } from "@/components/ui/sidebar"

/** The logo and app name at the top of the sidebar. Needs no data, so the loading sidebar shows it straight away too. */
export function SidebarBrand() {
  return (
    <SidebarMenu>
      <SidebarMenuItem>
        <SidebarMenuButton size="lg" asChild>
          <Link href="/">
            <div className="flex size-8 items-center justify-center rounded-md bg-sidebar-primary text-sidebar-primary-foreground">
              <Truck className="size-4" />
            </div>
            <div className="grid flex-1 text-left leading-tight">
              <span className="truncate text-sm font-semibold text-white">PT Cebu Service</span>
              <span className="truncate text-xs text-sidebar-foreground/70">Fleet &amp; repair</span>
            </div>
          </Link>
        </SidebarMenuButton>
      </SidebarMenuItem>
    </SidebarMenu>
  )
}

/** The owner credit line at the bottom of the sidebar. */
export function SidebarCredit() {
  return (
    <p className="px-2 pb-1 text-center text-[11px] text-sidebar-foreground/60 group-data-[collapsible=icon]:hidden">
      © 2026 Jerico Labajo | Full-Stack Developer
    </p>
  )
}
