import {
  BarChart3,
  CalendarDays,
  ClipboardList,
  History,
  LayoutDashboard,
  type LucideIcon,
  ReceiptText,
  ShieldCheck,
  UserPlus,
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
      { title: "Repair orders", href: "/repair-orders", icon: ClipboardList, permission: "repairOrders.view", ready: false },
      { title: "Scheduler", href: "/scheduler", icon: CalendarDays, permission: "scheduler.view", ready: false },
      { title: "Customers & fleet", href: "/customers", icon: Users, permission: "customers.view", ready: false },
      { title: "Mechanics", href: "/mechanics", icon: Wrench, permission: "mechanics.view", ready: false },
    ],
  },
  {
    label: "Finance",
    icon: ReceiptText,
    items: [
      { title: "Expenses", href: "/expenses", icon: ReceiptText, permission: "expenses.view", ready: false },
      { title: "Reports", href: "/reports", icon: BarChart3, permission: "reports.view", ready: false },
    ],
  },
  {
    label: "Administration",
    icon: ShieldCheck,
    items: [
      { title: "Employees", href: "/admin/employees", icon: UsersRound, permission: "employees.office.manage", ready: false },
      { title: "Employee registration", href: "/admin/employees/new", icon: UserPlus, permission: "employees.office.manage", ready: false },
      { title: "Users & roles", href: "/admin/users", icon: ShieldCheck, permission: "users.manage", ready: false },
      { title: "Transaction logs", href: "/admin/audit-logs", icon: History, permission: "auditLogs.view", ready: false },
    ],
  },
]
