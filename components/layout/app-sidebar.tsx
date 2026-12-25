"use client"

import Link from "next/link"
import { usePathname, useRouter, useSearchParams } from "next/navigation"
import { Fragment, useState, useTransition, type ReactNode } from "react"
import { toast } from "sonner"
import { SidebarBrand, SidebarCredit } from "@/components/layout/sidebar-parts"
import { ChevronDown, ChevronsUpDown, Clock3, LogOut, Settings } from "lucide-react"
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarMenuSub,
  SidebarMenuSubButton,
  SidebarMenuSubItem,
  SidebarRail,
} from "@/components/ui/sidebar"
import { signOut } from "@/features/auth/auth.actions"
import { can, type AppRole } from "@/lib/dal/permissions"
import { DASHBOARD_ITEM, NAV_GROUPS, type NavItem } from "./nav-config"

export type SidebarUser = { name: string; username: string; role: AppRole }

const ROLE_LABEL: Record<AppRole, string> = {
  admin: "Admin",
  manager: "Manager",
  service_admin: "Service Admin",
  staff: "Staff",
  mechanic: "Mechanic",
}

function isActive(pathname: string, href: string) {
  return href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`)
}

/** The Reports items differ only by `?tab=` (no tab means Profit and loss), so they are matched on the tab as well as the path. */
function isReportsHref(href: string) {
  return href === "/reports" || href.startsWith("/reports?")
}
function isActiveItem(pathname: string, search: URLSearchParams, href: string) {
  if (!isReportsHref(href)) return isActive(pathname, href)
  const tab = new URLSearchParams(href.split("?")[1] ?? "").get("tab") ?? "profit"
  return pathname === "/reports" && (search.get("tab") ?? "profit") === tab
}

function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join("")
}

function SoonTag() {
  return <Clock3 aria-label="Coming soon" className="ml-auto size-3.5 shrink-0 opacity-70" />
}

/** A small caption above a run of items in a group ("By period", "Overall"). */
function SectionCaption({ children }: { children: ReactNode }) {
  return <li className="px-2 pt-2 pb-0.5 text-xs font-semibold text-sidebar-foreground/60 first:pt-0">{children}</li>
}

function ItemLink({ item, pathname, search, siblings }: { item: NavItem; pathname: string; search: URLSearchParams; siblings: NavItem[] }) {
  // "/admin/employees/new" also starts with "/admin/employees": the longest matching link wins (the Reports items are matched on their tab instead).
  const active =
    item.ready &&
    isActiveItem(pathname, search, item.href) &&
    (isReportsHref(item.href) || !siblings.some((other) => other.href.length > item.href.length && isActive(pathname, other.href)))
  const marker = active ? "border-l-2 border-sidebar-primary bg-sidebar-accent text-sidebar-accent-foreground" : ""
  // On a report, the others keep the months chosen (a report is for a period): Mechanics for Oct–Dec stays Oct–Dec when you open Warranty.
  const from = search.get("from")
  const to = search.get("to")
  const keepPeriod = isReportsHref(item.href) && pathname === "/reports" && from && to && /^\d{4}-\d{2}$/.test(from) && /^\d{4}-\d{2}$/.test(to)
  const href = keepPeriod ? `${item.href}${item.href.includes("?") ? "&" : "?"}from=${from}&to=${to}` : item.href

  if (!item.ready) {
    return (
      <SidebarMenuSubButton asChild aria-disabled="true" className="pointer-events-none opacity-50">
        <span>
          <item.icon />
          <span className="truncate">{item.title}</span>
          <SoonTag />
        </span>
      </SidebarMenuSubButton>
    )
  }
  return (
    <SidebarMenuSubButton asChild isActive={active} className={marker}>
      <Link href={href}>
        <item.icon />
        <span>{item.title}</span>
      </Link>
    </SidebarMenuSubButton>
  )
}

export function AppSidebar({ user }: { user: SidebarUser }) {
  const pathname = usePathname()
  const search = useSearchParams()
  const router = useRouter()
  const [signingOut, startSignOut] = useTransition()
  // Groups the person opened or closed by hand; a group they have not touched is open, except Reports, which is a list to open when needed
  // (it is open while a report is on screen).
  const [toggled, setToggled] = useState<Record<string, boolean>>({})

  const groups = NAV_GROUPS.map((group) => ({
    ...group,
    items: group.items.filter((item) => can(user.role, item.permission)),
  })).filter((group) => group.items.length > 0)

  return (
    <Sidebar collapsible="icon">
      <SidebarHeader>
        <SidebarBrand />
      </SidebarHeader>

      <SidebarContent>
        {/* A mechanic has no dashboard: their home is their own tasks. */}
        {can(user.role, DASHBOARD_ITEM.permission) ? (
        <SidebarGroup>
          <SidebarGroupContent>
            <SidebarMenu>
              <SidebarMenuItem>
                <SidebarMenuButton
                  asChild
                  tooltip={DASHBOARD_ITEM.title}
                  isActive={isActive(pathname, DASHBOARD_ITEM.href)}
                  className={isActive(pathname, DASHBOARD_ITEM.href) ? "border-l-2 border-sidebar-primary" : ""}
                >
                  <Link href={DASHBOARD_ITEM.href}>
                    <DASHBOARD_ITEM.icon />
                    <span>{DASHBOARD_ITEM.title}</span>
                  </Link>
                </SidebarMenuButton>
              </SidebarMenuItem>
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
        ) : null}

        {groups.map((group) => {
          const hasActive = group.items.some((item) => item.ready && isActiveItem(pathname, search, item.href))
          const open = toggled[group.label] ?? (group.label !== "Reports" || hasActive)
          return (
            <Collapsible key={group.label} open={open} onOpenChange={(next) => setToggled((t) => ({ ...t, [group.label]: next }))} className="group/collapsible">
              <SidebarGroup>
                <SidebarGroupContent>
                  <SidebarMenu>
                    <SidebarMenuItem>
                      <CollapsibleTrigger asChild>
                        <SidebarMenuButton tooltip={group.label} isActive={hasActive}>
                          <group.icon />
                          <span className="font-medium">{group.label}</span>
                          <ChevronDown className="ml-auto transition-transform group-data-[state=open]/collapsible:rotate-180" />
                        </SidebarMenuButton>
                      </CollapsibleTrigger>
                      <CollapsibleContent>
                        <SidebarMenuSub>
                          {group.items.map((item) => (
                            <Fragment key={item.href}>
                              {item.section ? <SectionCaption>{item.section}</SectionCaption> : null}
                              <SidebarMenuSubItem>
                                <ItemLink item={item} pathname={pathname} search={search} siblings={group.items} />
                              </SidebarMenuSubItem>
                            </Fragment>
                          ))}
                        </SidebarMenuSub>
                      </CollapsibleContent>
                    </SidebarMenuItem>
                  </SidebarMenu>
                </SidebarGroupContent>
              </SidebarGroup>
            </Collapsible>
          )
        })}
      </SidebarContent>

      <SidebarFooter>
        <SidebarMenu>
          <SidebarMenuItem>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <SidebarMenuButton size="lg">
                  <div className="flex size-8 items-center justify-center rounded-full bg-white/15 text-xs font-semibold text-white">
                    {initials(user.name)}
                  </div>
                  <div className="grid flex-1 text-left leading-tight">
                    <span className="truncate text-sm font-medium text-white">{user.name}</span>
                    <span className="truncate text-xs text-sidebar-foreground/70">{ROLE_LABEL[user.role]}</span>
                  </div>
                  <ChevronsUpDown className="ml-auto size-4" />
                </SidebarMenuButton>
              </DropdownMenuTrigger>
              <DropdownMenuContent side="top" align="start" className="min-w-56">
                <DropdownMenuLabel className="font-normal">
                  <div className="text-sm font-medium">{user.name}</div>
                  <div className="text-xs text-muted-foreground">@{user.username}</div>
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuItem asChild>
                  <Link href="/settings">
                    <Settings /> Settings
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuItem
                  disabled={signingOut}
                  onClick={() => startSignOut(async () => {
                    await signOut()
                    toast.success("You signed out.")
                    router.replace("/login")
                  })}
                >
                  <LogOut /> {signingOut ? "Signing out…" : "Sign out"}
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </SidebarMenuItem>
        </SidebarMenu>
        <SidebarCredit />
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  )
}
