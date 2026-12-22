import {
  BarChart3,
  CalendarDays,
  ClipboardList,
  History,
  KeyRound,
  LayoutDashboard,
  Palette,
  type LucideIcon,
  ReceiptText,
  ShieldCheck,
  Users,
  UsersRound,
  Wrench,
} from "lucide-react"
import type { Permission } from "@/lib/dal/permissions"

export type NavItem = {
  title: string
  href: string
  icon: LucideIcon
  /** Who sees it; reuses the same map as buttons and Server Actions. */
  permission: Permission
  /** false until its build step is done: shown greyed out with a "Soon" tag. */
  ready: boolean
}

export type NavGroup = {
  label: string
  icon: LucideIcon
  items: NavItem[]
}

/** Dashboard sits above the groups. */
export const DASHBOARD_ITEM: NavItem = {
  title: "Dashboard",
  href: "/",
  icon: LayoutDashboard,
  permission: "dashboard.view",
  ready: true,
}

export const NAV_GROUPS: NavGroup[] = [
  {
    label: "Operations",
    icon: ClipboardList,
    items: [
      { title: "Repair orders", href: "/repair-orders", icon: ClipboardList, permission: "repairOrders.view", ready: true },
      { title: "Scheduler", href: "/scheduler", icon: CalendarDays, permission: "scheduler.view", ready: true },
      { title: "Customers & fleet", href: "/customers", icon: Users, permission: "customers.view", ready: true },
      { title: "Mechanics", href: "/mechanics", icon: Wrench, permission: "mechanics.view", ready: true },
    ],
  },
  {
    label: "Finance",
    icon: ReceiptText,
    items: [
      { title: "Expenses", href: "/expenses", icon: ReceiptText, permission: "expenses.view", ready: true },
      { title: "Reports", href: "/reports", icon: BarChart3, permission: "reports.view", ready: false },
    ],
  },
  {
    label: "Administration",
    icon: ShieldCheck,
    items: [
      { title: "Employees", href: "/admin/employees", icon: UsersRound, permission: "employees.office.manage", ready: true },
      { title: "Login requests", href: "/admin/login-requests", icon: KeyRound, permission: "employees.office.manage", ready: true },
      { title: "Users & roles", href: "/admin/users", icon: ShieldCheck, permission: "users.manage", ready: true },
      { title: "Transaction logs", href: "/admin/audit-logs", icon: History, permission: "auditLogs.view", ready: true },
      { title: "Design system", href: "/design-system", icon: Palette, permission: "designSystem.view", ready: true },
    ],
  },
]
