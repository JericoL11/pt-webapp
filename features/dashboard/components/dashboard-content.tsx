import Link from "next/link"
import { redirect } from "next/navigation"
import { BarChart3, CalendarDays, CheckCircle2, ClipboardList, Receipt, TriangleAlert, Wallet, type LucideIcon } from "lucide-react"
import { ReportChart } from "@/components/layout/report-chart"
import { SectionCard } from "@/components/layout/section-card"
import { StatGrid } from "@/components/layout/stat-grid"
import { StatTile } from "@/components/layout/stat-tile"
import { StatusBadge } from "@/components/layout/status-badge"
import { TrendChange } from "@/components/layout/trend-change"
import { ViewDetailsButton } from "@/components/layout/view-details-button"
import { Button } from "@/components/ui/button"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { TaskCard } from "@/features/scheduler/components/task-card"
import { formatMonth } from "@/features/reports/reports.schema"
import { can } from "@/lib/dal/permissions"
import { requireUser } from "@/lib/dal/user"
import { formatDate, formatMoney } from "@/lib/format"
import { listHref } from "@/lib/search-params"
import { DASHBOARD_ROWS, getDashboard, type Dashboard } from "../dashboard.queries"

const EMPTY = "rounded-md border border-dashed p-8 text-center text-sm text-muted-foreground"

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`

function SeeAll({ href, label }: { href: string; label: string }) {
  return <Button asChild variant="secondary" size="sm"><Link href={href}>{label}</Link></Button>
}

/** The headline numbers. Staff get the first two; the money tiles are back office only. */
function Tiles({ data, isStaffView }: { data: Dashboard; isStaffView: boolean }) {
  const { tasks, openOrders, money } = data
  const active = tasks.filter((t) => t.status !== "cancelled")
  const done = active.filter((t) => t.status === "completed").length
  return (
    <StatGrid>
      <StatTile
        label="Open repair orders"
        value={String(openOrders.total)}
        hint={openOrders.total === 0 ? "Nothing waiting" : "Waiting to be completed"}
        href="/repair-orders?status=pending"
      />
      <StatTile
        label={isStaffView ? "My tasks today" : "Today's tasks"}
        value={String(active.length)}
        hint={active.length === 0 ? "Nothing scheduled" : `${done} done, ${active.length - done} to do`}
        href="/scheduler"
      />
      {money ? (
        <>
          <StatTile
            label="This month's profit"
            value={formatMoney(money.thisMonth?.netProfit ?? 0)}
            hint={
              money.thisMonth
                ? <TrendChange now={money.thisMonth.netProfit} before={money.lastMonth?.netProfit ?? 0} since="from last month" />
                : "No completed orders yet this month"
            }
            negative={(money.thisMonth?.netProfit ?? 0) < 0}
            href={listHref("/reports", { from: data.today.slice(0, 7), to: data.today.slice(0, 7) })}
          />
          <StatTile
            label="Collectibles"
            value={formatMoney(money.collectibles.total)}
            hint={
              money.collectibles.count === 0
                ? "Everything is paid"
                : `${plural(money.collectibles.count, "order", "orders")} waiting for payment`
            }
            href={listHref("/reports", { tab: "collectibles" })}
          />
        </>
      ) : null}
    </StatGrid>
  )
}

/**
 * What needs someone to act, for back office. Every line opens the page showing exactly the things it counted: the unpaid-after-90-days line opens the
 * Collectibles tab on its "Over 90 days" group, and the expenses line opens the Expenses list on its Pending card, so the number on the
 * line is the number there.
 */
function NeedsAttention({ money, data }: { money: NonNullable<Dashboard["money"]>; data: Dashboard }) {
  const { overdue, pendingExpenses } = money.attention
  const items: { icon: LucideIcon; text: string; href: string }[] = []
  if (overdue.count > 0) {
    items.push({
      icon: TriangleAlert,
      text: `${plural(overdue.count, "completed order is", "completed orders are")} unpaid after 90 days (${formatMoney(overdue.total)})`,
      href: listHref("/reports", { tab: "collectibles", aging: "over-90" }),
    })
  }
  if (pendingExpenses > 0) {
    items.push({ icon: Receipt, text: `${plural(pendingExpenses, "expense is", "expenses are")} waiting to be completed`, href: listHref("/expenses", { status: "pending" }) })
  }
  return (
    <SectionCard title="Needs attention" icon={TriangleAlert}>
      {items.length === 0 ? (
        <p className="flex items-center gap-2 text-sm text-muted-foreground"><CheckCircle2 className="size-4 text-status-completed-foreground" aria-hidden /> All clear for {formatDate(data.today)}.</p>
      ) : (
        <ul className="grid gap-2 md:grid-cols-[repeat(auto-fit,minmax(16rem,1fr))]">
          {items.map((item) => (
            <li key={item.href}>
              <Link href={item.href} className="flex min-h-10 items-center gap-3 rounded-md border bg-status-pending p-3 text-sm transition-colors hover:shadow-sm">
                <item.icon className="size-4 shrink-0 text-status-pending-foreground" aria-hidden />
                <span>{item.text}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </SectionCard>
  )
}

function TodaySchedule({ data, isStaffView }: { data: Dashboard; isStaffView: boolean }) {
  const shown = data.tasks.slice(0, DASHBOARD_ROWS)
  const more = data.tasks.length - shown.length
  return (
    <SectionCard title={isStaffView ? "My tasks today" : "Today's schedule"} icon={CalendarDays} actions={<SeeAll href="/scheduler" label="View scheduler" />}>
      {shown.length === 0 ? (
        <p className={EMPTY}>No tasks today.</p>
      ) : (
        <ul className="space-y-2">
          {shown.map((t) => (
            <li key={t.id}><TaskCard task={t} showEmployee={!isStaffView} /></li>
          ))}
        </ul>
      )}
      {more > 0 ? <p className="text-sm text-muted-foreground">And {plural(more, "more task", "more tasks")} in the Scheduler.</p> : null}
    </SectionCard>
  )
}

function OpenOrders({ data }: { data: Dashboard }) {
  const { rows, total } = data.openOrders
  return (
    <SectionCard title="Open repair orders" icon={ClipboardList} actions={<SeeAll href="/repair-orders?status=pending" label="View all" />}>
      {rows.length === 0 ? (
        <p className={EMPTY}>No open repair orders.</p>
      ) : (
        <>
          <div className="overflow-hidden rounded-md border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>No.</TableHead>
                  <TableHead>Customer</TableHead>
                  <TableHead className="text-right">Action</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((r) => (
                  <TableRow key={r.id}>
                    <TableCell>
                      <Link href={`/repair-orders/${r.id}`} className="font-mono text-xs underline-offset-4 hover:underline">{r.roNo}</Link>
                      <div className="text-xs text-muted-foreground">{formatDate(r.roDate)}</div>
                    </TableCell>
                    <TableCell className="whitespace-normal">
                      <div className="font-medium">{r.customerName}</div>
                      <div className="flex flex-wrap items-center gap-1">
                        {r.vehicleLabel ? <span className="font-mono text-xs text-muted-foreground">{r.vehicleLabel}</span> : null}
                        {r.isWarranty ? <StatusBadge status="warranty" /> : null}
                        {r.pendingExpenses > 0 ? (
                          <StatusBadge status="expenses-pending" label={`${plural(r.pendingExpenses, "expense", "expenses")} pending`} />
                        ) : null}
                      </div>
                    </TableCell>
                    <TableCell>
                      <div className="flex justify-end"><ViewDetailsButton href={`/repair-orders/${r.id}`} name={r.roNo} /></div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
          {total > rows.length ? <p className="text-sm text-muted-foreground">Showing {rows.length} of {total}.</p> : null}
        </>
      )}
    </SectionCard>
  )
}

function Collectibles({ money }: { money: NonNullable<Dashboard["money"]> }) {
  const { count, total, oldest } = money.collectibles
  return (
    <SectionCard title="Collectibles" icon={Wallet} actions={<SeeAll href={listHref("/reports", { tab: "collectibles" })} label="View collectibles" />}>
      {oldest.length === 0 ? (
        <p className={EMPTY}>Nothing to collect. Every completed order is paid.</p>
      ) : (
        <>
          <div className="overflow-hidden rounded-md border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>No.</TableHead>
                  <TableHead>Customer</TableHead>
                  <TableHead className="text-right">Balance</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {oldest.map((r) => (
                  <TableRow key={r.repairOrderId}>
                    <TableCell>
                      <Link href={`/repair-orders/${r.repairOrderId}`} className="font-mono text-xs underline-offset-4 hover:underline">{r.roNo}</Link>
                    </TableCell>
                    <TableCell className="font-medium whitespace-normal">{r.customerName}</TableCell>
                    <TableCell className="text-right tabular-nums">
                      <div>{formatMoney(r.balance)}</div>
                      <div className="text-xs text-muted-foreground">waiting {plural(r.daysOutstanding, "day", "days")}</div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
          <p className="text-sm text-muted-foreground">
            The {oldest.length === count ? "" : `${oldest.length} longest-waiting of `}{plural(count, "order", "orders")}, {formatMoney(total)} in all.
          </p>
        </>
      )}
    </SectionCard>
  )
}

function ProfitByMonth({ money }: { money: NonNullable<Dashboard["money"]> }) {
  const { months } = money
  const first = months[0] ? formatMonth(months[0].month) : ""
  const last = months.length ? formatMonth(months[months.length - 1].month) : ""
  return (
    <SectionCard title="Profit by month" icon={BarChart3} actions={<SeeAll href={listHref("/reports", { from: money.chart.from, to: money.chart.to })} label="View profit report" />}>
      {months.length === 0 ? (
        <p className={EMPTY}>No completed repair orders in the last six months.</p>
      ) : (
        <>
          <ReportChart
            labels={months.map((m) => formatMonth(m.month))}
            series={[
              { label: "Total quotation", values: months.map((m) => m.totalQuotation), color: "chart-1" },
              { label: "Net profit", values: months.map((m) => m.netProfit), color: "chart-2" },
            ]}
            ariaLabel={`Total quotation and net profit by month, ${first} to ${last}`}
          />
          <div className="overflow-hidden rounded-md border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Month</TableHead>
                  <TableHead className="text-right">Quotation</TableHead>
                  <TableHead className="text-right">Net profit</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {months.map((m) => (
                  <TableRow key={m.month}>
                    <TableCell className="font-medium">{formatMonth(m.month)}</TableCell>
                    <TableCell className="text-right tabular-nums">{formatMoney(m.totalQuotation)}</TableCell>
                    <TableCell className={`text-right tabular-nums ${m.netProfit < 0 ? "text-destructive" : ""}`}>{formatMoney(m.netProfit)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
          <p className="text-sm text-muted-foreground">Net profit is the profit of completed orders minus the shop&apos;s overhead expenses.</p>
        </>
      )}
    </SectionCard>
  )
}

/** Everything under the greeting. Read in one go (see getDashboard), so the page shows one skeleton, then all of it. */
export async function DashboardContent() {
  // A mechanic's home is their own tasks; send them away before any query asks for what they may not read.
  const user = await requireUser()
  if (!can(user.role, "dashboard.view")) redirect("/scheduler")
  const data = await getDashboard()
  const isStaffView = data.money === null
  return (
    <div className="space-y-6">
      <Tiles data={data} isStaffView={isStaffView} />
      {data.money ? <NeedsAttention money={data.money} data={data} /> : null}
      <div className="grid items-start gap-6 lg:grid-cols-2">
        <TodaySchedule data={data} isStaffView={isStaffView} />
        <OpenOrders data={data} />
      </div>
      {data.money ? (
        <div className="grid items-start gap-6 lg:grid-cols-2">
          <Collectibles money={data.money} />
          <ProfitByMonth money={data.money} />
        </div>
      ) : null}
    </div>
  )
}
