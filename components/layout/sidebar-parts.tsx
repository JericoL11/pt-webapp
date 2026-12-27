import Link from "next/link"
import { BadgeCheck, CircleAlert, Handshake, ShieldCheck, TriangleAlert, Truck, UserRound } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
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

/** One titled paragraph of the "About this system" popover. */
function AboutItem({ icon: Icon, title, children }: { icon: typeof Truck; title: string; children: React.ReactNode }) {
  return (
    <div className="flex gap-2">
      <Icon className="mt-0.5 size-3.5 shrink-0 text-primary" />
      <div>
        <p className="font-semibold text-primary">{title}</p>
        <p className="mt-0.5 text-muted-foreground">{children}</p>
      </div>
    </div>
  )
}

/** The owner credit line at the bottom of the sidebar. */
export function SidebarCredit() {
  return (
    <div className="relative px-10 pb-1 text-center text-[11px] text-sidebar-foreground/60 group-data-[collapsible=icon]:hidden">
      <p>
        © 2026 Jerico Labajo
        <br />
        Full-Stack Developer
      </p>
      <Popover>
        <PopoverTrigger asChild>
          <Button type="button" variant="ghost" size="icon" className="absolute top-1/2 right-0 size-10 -translate-y-1/2 text-sidebar-foreground/70 hover:bg-sidebar-accent hover:text-white" aria-label="About this system">
            <CircleAlert />
          </Button>
        </PopoverTrigger>
        <PopoverContent side="top" align="end" className="max-h-(--radix-popover-content-available-height) w-64 max-w-[calc(100vw-2rem)] gap-0 overflow-y-auto rounded-lg p-0 text-xs shadow-xl">
          <p className="flex items-center gap-2 bg-status-pending px-3 py-2 text-sm font-semibold text-status-pending-foreground">
            <TriangleAlert className="size-4 shrink-0" />
            About this system
          </p>
          <div className="space-y-2.5 p-3">
            <AboutItem icon={UserRound} title="Built for">
              Mary Jane P. Belaniso (Service Admin), to help her with her work: repair orders, customers and vehicles, expenses, work
              schedules and reports in one place.
            </AboutItem>
            <AboutItem icon={BadgeCheck} title="Ownership">
              © 2026 Jerico Labajo. All rights reserved.
            </AboutItem>
            <AboutItem icon={Handshake} title="Availability">
              This system is offered for sale to the company. Please talk to the developer about the price and terms.
            </AboutItem>
            <AboutItem icon={ShieldCheck} title="Data privacy">
              All company and customer information in this system is private and confidential. It is for authorized users only, for the
              company&apos;s business, and must not be copied or shared without permission.
            </AboutItem>
          </div>
        </PopoverContent>
      </Popover>
    </div>
  )
}
