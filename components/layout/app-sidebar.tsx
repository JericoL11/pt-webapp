"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import { useTransition } from "react"
import { ChevronDown, ChevronsUpDown, Clock3, LogOut, Settings, Truck } from "lucide-react"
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
}

function isActive(pathname: string, href: string) {
  return href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`)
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

function ItemLink({ item, pathname, siblings }: { item: NavItem; pathname: string; siblings: NavItem[] }) {
  // "/admin/employees/new" also starts with "/admin/employees": the longest matching link wins.
  const active =
    item.ready &&
    isActive(pathname, item.href) &&
    !siblings.some((other) => other.href.length > item.href.length && isActive(pathname, other.href))
  const marker = active ? "border-l-2 border-sidebar-primary bg-sidebar-accent text-sidebar-accent-foreground" : ""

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
      <Link href={item.href}>
        <item.icon />
        <span>{item.title}</span>
      </Link>
    </SidebarMenuSubButton>
  )
}

export function AppSidebar({ user }: { user: SidebarUser }) {
  const pathname = usePathname()
  const [signingOut, startSignOut] = useTransition()

  const groups = NAV_GROUPS.map((group) => ({
    ...group,
    items: group.items.filter((item) => can(user.role, item.permission)),
  })).filter((group) => group.items.length > 0)

  return (
    <Sidebar collapsible="icon">
      <SidebarHeader>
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
      </SidebarHeader>

      <SidebarContent>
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

        {groups.map((group) => {
          const hasActive = group.items.some((item) => item.ready && isActive(pathname, item.href))
          return (
            <Collapsible key={group.label} defaultOpen className="group/collapsible">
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
                            <SidebarMenuSubItem key={item.href}>
                              <ItemLink item={item} pathname={pathname} siblings={group.items} />
                            </SidebarMenuSubItem>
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
                  onClick={() => startSignOut(() => signOut())}
                >
                  <LogOut /> {signingOut ? "Signing out…" : "Sign out"}
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </SidebarMenuItem>
        </SidebarMenu>
        <p className="px-2 pb-1 text-center text-[11px] text-sidebar-foreground/60 group-data-[collapsible=icon]:hidden">
          @2026 Jerico Labajo | Software Developer
        </p>
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  )
}
