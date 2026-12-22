import "server-only"
import { can, rolesFor } from "@/lib/dal/permissions"
import { requireRole } from "@/lib/dal/user"
import { todayInManila } from "@/lib/dates"
import { getCollectibles, getMonthlyPnl, type CollectibleRow, type MonthlyPnlRow } from "@/features/reports/reports.queries"
import { listExpenses } from "@/features/expenses/expenses.queries"
import { listRepairOrders, type RepairOrderRow } from "@/features/repair-orders/repair-orders.queries"
import { getTasksOn, type TaskRow } from "@/features/scheduler/scheduler.queries"
import { LIST_MAX_ROWS } from "@/lib/search-params"

/** Months the profit chart shows: the current month and the five before it. */
const CHART_MONTHS = 6
/** Rows each list on the Dashboard shows; the "View all" link opens the full page. */
export const DASHBOARD_ROWS = 8
export const DASHBOARD_COLLECTIBLES = 5

/** Things that need someone to act, counted for back office. */
export type Attention = {
  /** Completed orders still unpaid after more than 90 days, and what they owe. */
  overdue: { count: number; total: number }
  /** Expenses (any order, and overhead) still waiting to be completed: the Expenses page's Pending card. */
  pendingExpenses: number
}

export type DashboardMoney = {
  /** The last months with completed orders or overhead, oldest first (for the chart and its table). */
  months: MonthlyPnlRow[]
  /** The current month's row, or null when nothing is completed yet this month. */
  thisMonth: MonthlyPnlRow | null
  /** The month before, or null when nothing was completed then: what the profit tile is compared with. */
  lastMonth: MonthlyPnlRow | null
  /** The months the chart covers ("2026-07" to "2026-12"), so "View reports" opens the same period. */
  chart: { from: string; to: string }
  attention: Attention
  collectibles: { count: number; total: number; oldest: CollectibleRow[] }
}

export type Dashboard = {
  /** Today in Manila, "2026-12-22". */
  today: string
  tasks: TaskRow[]
  openOrders: { rows: RepairOrderRow[]; total: number }
  /** Profit and balances. Null for Staff: they never ask for money figures, and the report views return nothing for them anyway. */
  money: DashboardMoney | null
}

/** "2026-12-22" and 5 give "2026-07": the first month of a window that ends in the date's month. */
function monthsBack(today: string, back: number): string {
  const [y, m] = today.split("-").map(Number)
  const index = y * 12 + (m - 1) - back
  return `${Math.floor(index / 12)}-${String((index % 12) + 1).padStart(2, "0")}`
}

/**
 * Everything the Dashboard shows, read in parallel. Every role gets today's tasks and the open repair orders (the database
 * limits Staff to their own tasks); only back office also gets profit and collectibles.
 */
export async function getDashboard(): Promise<Dashboard> {
  const user = await requireRole(rolesFor("dashboard.view"))
  const today = await todayInManila()
  const seesMoney = can(user.role, "reports.view")
  const thisMonth = today.slice(0, 7)

  const [tasks, openOrders, months, collectibles, expenses] = await Promise.all([
    getTasksOn(today),
    // All the open orders are read (the lists read at most this many anyway), so the ones with a pending expense can be counted; eight are shown.
    listRepairOrders({ status: "pending", limit: LIST_MAX_ROWS }),
    seesMoney ? getMonthlyPnl({ from: monthsBack(today, CHART_MONTHS - 1), to: thisMonth }) : Promise.resolve(null),
    seesMoney ? getCollectibles() : Promise.resolve(null),
    // Only the count of the Pending card is used: the same number the Expenses page shows.
    seesMoney ? listExpenses({ limit: 1 }) : Promise.resolve(null),
  ])

  return {
    today,
    tasks,
    openOrders: { rows: openOrders.rows.slice(0, DASHBOARD_ROWS), total: openOrders.total },
    money:
      months && collectibles && expenses
        ? {
            months,
            thisMonth: months.find((m) => m.month.startsWith(thisMonth)) ?? null,
            lastMonth: months.find((m) => m.month.startsWith(monthsBack(today, 1))) ?? null,
            chart: { from: monthsBack(today, CHART_MONTHS - 1), to: thisMonth },
            attention: {
              overdue: {
                count: collectibles.filter((r) => r.daysOutstanding > 90).length,
                total: collectibles.filter((r) => r.daysOutstanding > 90).reduce((sum, r) => sum + r.balance, 0),
              },
              pendingExpenses: expenses.counts.pending ?? 0,
            },
            // Collectibles come oldest first, so the first rows are the ones waiting longest.
            collectibles: {
              count: collectibles.length,
              total: collectibles.reduce((sum, r) => sum + r.balance, 0),
              oldest: collectibles.slice(0, DASHBOARD_COLLECTIBLES),
            },
          }
        : null,
  }
}
