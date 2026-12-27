import Link from "next/link"
import { BarChart3, ClipboardList, Coins, ShieldCheck, Users, Wallet, Wrench } from "lucide-react"
import { ReportChart } from "@/components/layout/report-chart"
import { SectionCard } from "@/components/layout/section-card"
import { StatGrid } from "@/components/layout/stat-grid"
import { StatTile } from "@/components/layout/stat-tile"
import { TrendChange } from "@/components/layout/trend-change"
import { StatusBadge } from "@/components/layout/status-badge"
import { VipBadge } from "@/components/layout/vip-badge"
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { formatDate, formatMoney } from "@/lib/format"
import {
  getCollectibles, getCustomerRevenue, getMechanicJobs, getMonthlyPnl, getWarrantySummary, listReportExpenses, listReportRepairOrders, totalsByCategory,
} from "../reports.queries"
import { AGING_FILTERS, formatMonth, periodLabel, previousPeriod, type ReportPeriod } from "../reports.schema"

const EMPTY = "rounded-md border border-dashed p-8 text-center text-sm text-muted-foreground"

const percent = (part: number, whole: number) => (whole === 0 ? "—" : `${((part / whole) * 100).toFixed(1)}%`)

type Totals = { quotation: number; profit: number; overhead: number; net: number; orders: number }
function totalsOf(rows: Awaited<ReturnType<typeof getMonthlyPnl>>): Totals {
  const sum = (pick: (r: (typeof rows)[number]) => number) => rows.reduce((total, r) => total + pick(r), 0)
  return { quotation: sum((r) => r.totalQuotation), profit: sum((r) => r.profit), overhead: sum((r) => r.overheadExpense), net: sum((r) => r.netProfit), orders: sum((r) => r.roCount) }
}

/** The headline numbers of the period, each with its change from the period of the same length before it. */
export async function ReportTiles({ period }: { period: ReportPeriod }) {
  const [rows, earlier] = await Promise.all([getMonthlyPnl(period), getMonthlyPnl(previousPeriod(period))])
  const now = totalsOf(rows)
  const before = totalsOf(earlier)
  return (
    <StatGrid>
      <StatTile label="Total quotation" help={<p>The total charged on the completed repair orders of these months.</p>} value={formatMoney(now.quotation)} hint={<TrendChange now={now.quotation} before={before.quotation} />} />
      <StatTile label="Profit" help={<p>Total quotation minus mechanic overtime and the completed expenses of those repair orders.</p>} value={formatMoney(now.profit)} negative={now.profit < 0} hint={<TrendChange now={now.profit} before={before.profit} />} />
      <StatTile label="Shop overhead" help={<p>Completed expenses that belong to no repair order, such as a mechanic&apos;s unused daily rate hours.</p>} value={formatMoney(now.overhead)} hint={<TrendChange now={now.overhead} before={before.overhead} lowerIsBetter />} />
      <StatTile label="Net profit" help={<p>Profit minus shop overhead: what the shop really keeps.</p>} value={formatMoney(now.net)} negative={now.net < 0} hint={<TrendChange now={now.net} before={before.net} />} />
    </StatGrid>
  )
}

/** The chart and the table of the Monthly P&L. */
export async function MonthlySection({ period }: { period: ReportPeriod }) {
  const rows = await getMonthlyPnl(period)
  const sum = (pick: (r: (typeof rows)[number]) => number) => rows.reduce((total, r) => total + pick(r), 0)
  const quotation = sum((r) => r.totalQuotation)
  const profit = sum((r) => r.profit)
  const overhead = sum((r) => r.overheadExpense)
  const net = sum((r) => r.netProfit)
  const orders = sum((r) => r.roCount)
  const label = periodLabel(period)

  return (
    <div className="space-y-6">
      <SectionCard title="Monthly profit and loss" icon={BarChart3}>
        {rows.length === 0 ? (
          <p className={EMPTY}>No completed repair orders in {label}.</p>
        ) : (
          <>
            <ReportChart
              labels={rows.map((r) => formatMonth(r.month))}
              series={[
                { label: "Total quotation", values: rows.map((r) => r.totalQuotation), color: "chart-1" },
                { label: "Profit", values: rows.map((r) => r.profit), color: "chart-2" },
              ]}
              ariaLabel={`Total quotation and profit by month, ${label}`}
            />
            <div className="overflow-hidden rounded-md border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Month</TableHead>
                    <TableHead className="text-right">Orders</TableHead>
                    <TableHead className="text-right">Total quotation</TableHead>
                    <TableHead className="hidden text-right md:table-cell">Mechanic overtime</TableHead>
                    <TableHead className="hidden text-right md:table-cell">Actual expense</TableHead>
                    <TableHead className="text-right">Profit</TableHead>
                    <TableHead className="hidden text-right lg:table-cell">Margin</TableHead>
                    <TableHead className="hidden text-right lg:table-cell">Overhead</TableHead>
                    <TableHead className="text-right">Net profit</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {rows.map((r) => (
                    <TableRow key={r.month}>
                      <TableCell className="font-medium">{formatMonth(r.month)}</TableCell>
                      <TableCell className="text-right tabular-nums">{r.roCount}</TableCell>
                      <TableCell className="text-right tabular-nums">{formatMoney(r.totalQuotation)}</TableCell>
                      <TableCell className="hidden text-right tabular-nums md:table-cell">{formatMoney(r.mechanicOvertime)}</TableCell>
                      <TableCell className="hidden text-right tabular-nums md:table-cell">{formatMoney(r.actualExpense)}</TableCell>
                      <TableCell className={`text-right tabular-nums ${r.profit < 0 ? "text-destructive" : ""}`}>{formatMoney(r.profit)}</TableCell>
                      <TableCell className="hidden text-right tabular-nums lg:table-cell">{percent(r.profit, r.totalQuotation)}</TableCell>
                      <TableCell className="hidden text-right tabular-nums lg:table-cell">{formatMoney(r.overheadExpense)}</TableCell>
                      <TableCell className={`text-right tabular-nums ${r.netProfit < 0 ? "text-destructive" : ""}`}>{formatMoney(r.netProfit)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
                <TableFooter>
                  <TableRow className="font-semibold">
                    <TableCell>Total</TableCell>
                    <TableCell className="text-right tabular-nums">{orders}</TableCell>
                    <TableCell className="text-right tabular-nums">{formatMoney(quotation)}</TableCell>
                    <TableCell className="hidden text-right tabular-nums md:table-cell">{formatMoney(sum((r) => r.mechanicOvertime))}</TableCell>
                    <TableCell className="hidden text-right tabular-nums md:table-cell">{formatMoney(sum((r) => r.actualExpense))}</TableCell>
                    <TableCell className="text-right tabular-nums">{formatMoney(profit)}</TableCell>
                    <TableCell className="hidden text-right tabular-nums lg:table-cell">{percent(profit, quotation)}</TableCell>
                    <TableCell className="hidden text-right tabular-nums lg:table-cell">{formatMoney(overhead)}</TableCell>
                    <TableCell className="text-right tabular-nums">{formatMoney(net)}</TableCell>
                  </TableRow>
                </TableFooter>
              </Table>
            </div>
            <p className="text-sm text-muted-foreground">
              Only completed repair orders count, by the order&apos;s date. Profit is the quotation minus mechanic overtime and completed expenses.
            </p>
          </>
        )}
      </SectionCard>
    </div>
  )
}

const quotationOf = (r: { partsCharge: number; laborCharge: number; mobilization: number; miscellaneous: number; discount: number; vat: number }) => r.partsCharge + r.laborCharge + r.mobilization + r.miscellaneous - r.discount + r.vat

/**
 * The repair orders of the period, in the columns of the client's own monthly sheet (the same as the Excel file): every order, whatever its status; the
 * totals count completed orders only, like every other report. PAYMENT DATE says "Collectible" while a finished order is not paid, as the client writes it.
 */
export async function RepairOrdersSection({ period }: { period: ReportPeriod }) {
  const rows = await listReportRepairOrders(period)
  const completed = rows.filter((r) => r.status === "completed")
  const sum = (pick: (r: (typeof rows)[number]) => number) => completed.reduce((total, r) => total + pick(r), 0)
  const quotation = sum(quotationOf)
  const overtime = sum((r) => r.mechanicOvertime)
  const expense = sum((r) => r.actualExpense)
  return (
    <SectionCard title="Repair orders" icon={ClipboardList}>
      {rows.length === 0 ? (
        <p className={EMPTY}>No repair orders in {periodLabel(period)}.</p>
      ) : (
        <>
          <div className="overflow-hidden rounded-md border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>RO #</TableHead>
                  <TableHead className="hidden md:table-cell">Date</TableHead>
                  <TableHead>Customer / unit</TableHead>
                  <TableHead className="hidden lg:table-cell">Mechanics</TableHead>
                  <TableHead className="hidden text-right xl:table-cell">Spare parts</TableHead>
                  <TableHead className="hidden text-right xl:table-cell">Labor</TableHead>
                  <TableHead className="hidden text-right xl:table-cell">Mobilization</TableHead>
                  <TableHead className="hidden text-right xl:table-cell">Misc.</TableHead>
                  <TableHead className="hidden text-right xl:table-cell">Discount</TableHead>
                  <TableHead className="text-right">Total quotation</TableHead>
                  <TableHead className="hidden text-right lg:table-cell">Overtime</TableHead>
                  <TableHead className="hidden text-right lg:table-cell">Expense</TableHead>
                  <TableHead className="text-right">Profit</TableHead>
                  <TableHead className="hidden md:table-cell">Payment date</TableHead>
                  <TableHead>Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((r) => {
                  const total = quotationOf(r)
                  const profit = total - r.mechanicOvertime - r.actualExpense
                  const unit = r.plateNo ?? r.unitType
                  return (
                    <TableRow key={r.id}>
                      <TableCell className="font-mono text-xs">
                        <Link href={`/repair-orders/${r.id}`} className="font-medium text-primary underline underline-offset-4 hover:text-primary/80">{r.roNo}</Link>
                      </TableCell>
                      <TableCell className="hidden md:table-cell">{formatDate(r.roDate)}</TableCell>
                      <TableCell className="whitespace-normal">
                        <span className="inline-flex flex-wrap items-center gap-2">{r.customerName}{r.isVip ? <VipBadge /> : null}{r.isWarranty ? <StatusBadge status="warranty" /> : null}</span>
                        {unit ? <div className="font-mono text-xs text-muted-foreground">{unit}</div> : null}
                      </TableCell>
                      <TableCell className="hidden whitespace-normal lg:table-cell">{r.mechanics.length ? r.mechanics.join(", ") : "—"}</TableCell>
                      <TableCell className="hidden text-right tabular-nums xl:table-cell">{formatMoney(r.partsCharge)}</TableCell>
                      <TableCell className="hidden text-right tabular-nums xl:table-cell">{formatMoney(r.laborCharge)}</TableCell>
                      <TableCell className="hidden text-right tabular-nums xl:table-cell">{formatMoney(r.mobilization)}</TableCell>
                      <TableCell className="hidden text-right tabular-nums xl:table-cell">{formatMoney(r.miscellaneous)}</TableCell>
                      <TableCell className="hidden text-right tabular-nums xl:table-cell">{formatMoney(r.discount)}</TableCell>
                      <TableCell className="text-right tabular-nums">{formatMoney(total)}</TableCell>
                      <TableCell className="hidden text-right tabular-nums lg:table-cell">{formatMoney(r.mechanicOvertime)}</TableCell>
                      <TableCell className="hidden text-right tabular-nums lg:table-cell">{formatMoney(r.actualExpense)}</TableCell>
                      <TableCell className={`text-right tabular-nums ${profit < 0 ? "text-destructive" : ""}`}>{formatMoney(profit)}</TableCell>
                      <TableCell className="hidden md:table-cell">
                        {r.lastPaymentDate ? formatDate(r.lastPaymentDate) : r.status === "completed" && total - r.amountPaid > 0 ? "Collectible" : "—"}
                      </TableCell>
                      <TableCell><StatusBadge status={r.status} /></TableCell>
                    </TableRow>
                  )
                })}
              </TableBody>
              <TableFooter>
                <TableRow className="font-semibold">
                  <TableCell>Total</TableCell>
                  <TableCell className="hidden md:table-cell" />
                  <TableCell>{completed.length} completed of {rows.length}</TableCell>
                  <TableCell className="hidden lg:table-cell" />
                  <TableCell className="hidden text-right tabular-nums xl:table-cell">{formatMoney(sum((r) => r.partsCharge))}</TableCell>
                  <TableCell className="hidden text-right tabular-nums xl:table-cell">{formatMoney(sum((r) => r.laborCharge))}</TableCell>
                  <TableCell className="hidden text-right tabular-nums xl:table-cell">{formatMoney(sum((r) => r.mobilization))}</TableCell>
                  <TableCell className="hidden text-right tabular-nums xl:table-cell">{formatMoney(sum((r) => r.miscellaneous))}</TableCell>
                  <TableCell className="hidden text-right tabular-nums xl:table-cell">{formatMoney(sum((r) => r.discount))}</TableCell>
                  <TableCell className="text-right tabular-nums">{formatMoney(quotation)}</TableCell>
                  <TableCell className="hidden text-right tabular-nums lg:table-cell">{formatMoney(overtime)}</TableCell>
                  <TableCell className="hidden text-right tabular-nums lg:table-cell">{formatMoney(expense)}</TableCell>
                  <TableCell className="text-right tabular-nums">{formatMoney(quotation - overtime - expense)}</TableCell>
                  <TableCell className="hidden md:table-cell" />
                  <TableCell />
                </TableRow>
              </TableFooter>
            </Table>
          </div>
          <p className="text-sm text-muted-foreground">
            Every order of the period is listed; the totals count completed orders only. Profit is the quotation minus mechanic overtime and completed expenses.
          </p>
        </>
      )}
    </SectionCard>
  )
}

/**
 * Completed orders that still have a balance, grouped by how long they have waited. The four group tiles are filters: one opens
 * `?aging=over-90` and the table shows only that group (the Dashboard's "unpaid after 90 days" lands exactly there); the open tile clears it.
 */
export async function CollectiblesSection({ aging, agingHref }: { aging?: string; agingHref: (value?: string) => string }) {
  const rows = await getCollectibles()
  const balance = rows.reduce((total, r) => total + r.balance, 0)
  const byBucket = AGING_FILTERS.map(({ value, bucket }) => ({
    value,
    bucket,
    count: rows.filter((r) => r.aging === bucket).length,
    total: rows.filter((r) => r.aging === bucket).reduce((t, r) => t + r.balance, 0),
  }))
  const chosen = byBucket.find((b) => b.value === aging)
  const shown = chosen ? rows.filter((r) => r.aging === chosen.bucket) : rows

  return (
    <SectionCard title="Collectibles" icon={Wallet}>
      {rows.length === 0 ? (
        <p className={EMPTY}>Nothing to collect. Every completed repair order is paid.</p>
      ) : (
        <>
          <p className="text-sm text-muted-foreground">
            <span className="font-semibold text-foreground tabular-nums">{formatMoney(balance)}</span> still to collect from {rows.length} completed {rows.length === 1 ? "order" : "orders"}, by how long they have waited.
          </p>
          <StatGrid>
            {byBucket.map((b) => (
              <StatTile
                key={b.value} label={b.bucket} value={formatMoney(b.total)} hint={`${b.count} ${b.count === 1 ? "order" : "orders"}`}
                href={agingHref(chosen?.value === b.value ? undefined : b.value)} active={chosen?.value === b.value}
              />
            ))}
          </StatGrid>
          {chosen ? (
            <p className="flex flex-wrap items-center gap-2 text-sm">
              <span>Showing only the {shown.length} {shown.length === 1 ? "order" : "orders"} waiting <span className="font-medium">{chosen.bucket.toLowerCase()}</span>.</span>
              <Link href={agingHref()} className="font-medium text-primary underline underline-offset-4 hover:text-primary/80">Show all {rows.length}</Link>
            </p>
          ) : null}
          <div className="overflow-hidden rounded-md border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Repair order</TableHead>
                  <TableHead>Customer</TableHead>
                  <TableHead className="hidden md:table-cell">Order date</TableHead>
                  <TableHead className="hidden text-right lg:table-cell">Total quotation</TableHead>
                  <TableHead className="hidden text-right lg:table-cell">Paid</TableHead>
                  <TableHead className="text-right">Balance</TableHead>
                  <TableHead className="hidden md:table-cell">Waiting</TableHead>
                  <TableHead className="hidden md:table-cell">Payment</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {shown.map((r) => (
                  <TableRow key={r.repairOrderId}>
                    <TableCell className="font-mono text-xs">
                      <Link href={`/repair-orders/${r.repairOrderId}`} className="font-medium text-primary underline underline-offset-4 hover:text-primary/80">{r.roNo}</Link>
                    </TableCell>
                    <TableCell>
                      <span className="inline-flex flex-wrap items-center gap-2">{r.customerName}{r.isVip ? <VipBadge /> : null}</span>
                      <div className="text-xs text-muted-foreground md:hidden">{r.daysOutstanding} days · {r.aging}</div>
                    </TableCell>
                    <TableCell className="hidden md:table-cell">{formatDate(r.roDate)}</TableCell>
                    <TableCell className="hidden text-right tabular-nums lg:table-cell">{formatMoney(r.totalQuotation)}</TableCell>
                    <TableCell className="hidden text-right tabular-nums lg:table-cell">{formatMoney(r.amountPaid)}</TableCell>
                    <TableCell className="text-right font-medium tabular-nums">{formatMoney(r.balance)}</TableCell>
                    <TableCell className="hidden md:table-cell">{r.daysOutstanding} days · {r.aging}</TableCell>
                    <TableCell className="hidden md:table-cell"><StatusBadge status={r.paymentStatus} /></TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
          <p className="text-sm text-muted-foreground">Days are counted from the order&apos;s date, up to today.</p>
        </>
      )}
    </SectionCard>
  )
}

/** Jobs and revenue per mechanic or helper. */
export async function MechanicsSection({ period }: { period: ReportPeriod }) {
  const rows = await getMechanicJobs(period)
  return (
    <SectionCard title="Per mechanic" icon={Wrench}>
      {rows.length === 0 ? (
        <p className={EMPTY}>No completed tasks on completed repair orders in {periodLabel(period)}.</p>
      ) : (
        <>
          <div className="overflow-hidden rounded-md border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Mechanic</TableHead>
                  <TableHead className="hidden md:table-cell">Position</TableHead>
                  <TableHead className="text-right">Orders</TableHead>
                  <TableHead className="hidden text-right md:table-cell">Tasks</TableHead>
                  <TableHead className="text-right">Revenue share</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((r) => (
                  <TableRow key={r.employeeId}>
                    <TableCell>
                      <Link href={`/mechanics/${r.employeeId}`} className="font-medium underline-offset-4 hover:underline">{r.name}</Link>
                      <div className="font-mono text-xs text-muted-foreground">{r.employeeNo}</div>
                    </TableCell>
                    <TableCell className="hidden capitalize md:table-cell">{r.position ?? "—"}</TableCell>
                    <TableCell className="text-right tabular-nums">{r.jobs}</TableCell>
                    <TableCell className="hidden text-right tabular-nums md:table-cell">{r.tasks}</TableCell>
                    <TableCell className="text-right tabular-nums">{formatMoney(r.revenue)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
          <p className="text-sm text-muted-foreground">
            An order counts for a person who completed at least one task on it. Its quotation is shared equally between the people who did.
          </p>
        </>
      )}
    </SectionCard>
  )
}

/** Revenue and profit per customer, biggest first (top 20). */
export async function CustomersSection() {
  const all = await getCustomerRevenue()
  const rows = all.slice(0, 20)
  return (
    <SectionCard title="Per customer" icon={Users}>
      {rows.length === 0 ? (
        <p className={EMPTY}>No completed repair orders yet.</p>
      ) : (
        <>
          <div className="overflow-hidden rounded-md border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Customer</TableHead>
                  <TableHead className="text-right">Orders</TableHead>
                  <TableHead className="text-right">Total quotation</TableHead>
                  <TableHead className="hidden text-right md:table-cell">Profit</TableHead>
                  <TableHead className="hidden text-right md:table-cell">Paid</TableHead>
                  <TableHead className="text-right">Balance</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((r) => (
                  <TableRow key={r.customerId}>
                    <TableCell>
                      <Link href={`/customers/${r.customerId}`} className="inline-flex flex-wrap items-center gap-2 font-medium underline-offset-4 hover:underline">
                        {r.name}{r.isVip ? <VipBadge /> : null}
                      </Link>
                    </TableCell>
                    <TableCell className="text-right tabular-nums">{r.roCount}</TableCell>
                    <TableCell className="text-right tabular-nums">{formatMoney(r.totalQuotation)}</TableCell>
                    <TableCell className="hidden text-right tabular-nums md:table-cell">{formatMoney(r.profit)}</TableCell>
                    <TableCell className="hidden text-right tabular-nums md:table-cell">{formatMoney(r.amountPaid)}</TableCell>
                    <TableCell className="text-right tabular-nums">{formatMoney(r.balance)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
          <p className="text-sm text-muted-foreground">
            All completed orders to date, not only the period above.{all.length > rows.length ? ` Showing the top ${rows.length} of ${all.length} customers.` : ""}
          </p>
        </>
      )}
    </SectionCard>
  )
}

/** Under-warranty and out-of-warranty jobs per month. */
export async function WarrantySection({ period }: { period: ReportPeriod }) {
  const rows = await getWarrantySummary(period)
  const label = periodLabel(period)
  return (
    <SectionCard title="Warranty" icon={ShieldCheck}>
      {rows.length === 0 ? (
        <p className={EMPTY}>No completed repair orders in {label}.</p>
      ) : (
        <>
          <ReportChart
            labels={rows.map((r) => formatMonth(r.month))}
            series={[
              { label: "Under warranty", values: rows.map((r) => r.warrantyJobs), color: "chart-3" },
              { label: "Not under warranty", values: rows.map((r) => r.nonWarrantyJobs), color: "chart-1" },
            ]}
            money={false}
            ariaLabel={`Completed jobs under warranty and not, by month, ${label}`}
          />
          <div className="overflow-hidden rounded-md border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Month</TableHead>
                  <TableHead className="text-right">Warranty jobs</TableHead>
                  <TableHead className="hidden text-right md:table-cell">Warranty quotation</TableHead>
                  <TableHead className="text-right">Other jobs</TableHead>
                  <TableHead className="hidden text-right md:table-cell">Other quotation</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((r) => (
                  <TableRow key={r.month}>
                    <TableCell className="font-medium">{formatMonth(r.month)}</TableCell>
                    <TableCell className="text-right tabular-nums">{r.warrantyJobs}</TableCell>
                    <TableCell className="hidden text-right tabular-nums md:table-cell">{formatMoney(r.warrantyQuotation)}</TableCell>
                    <TableCell className="text-right tabular-nums">{r.nonWarrantyJobs}</TableCell>
                    <TableCell className="hidden text-right tabular-nums md:table-cell">{formatMoney(r.nonWarrantyQuotation)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </>
      )}
    </SectionCard>
  )
}

/** What the shop spent in the period, by category (completed expenses only, like the profit). */
export async function ExpensesSection({ period }: { period: ReportPeriod }) {
  const expenses = await listReportExpenses(period)
  const rows = totalsByCategory(expenses)
  const total = rows.reduce((t, r) => t + r.total, 0)
  const label = periodLabel(period)
  return (
    <SectionCard title="Expenses by category" icon={Coins}>
      {rows.length === 0 ? (
        <p className={EMPTY}>No completed expenses in {label}.</p>
      ) : (
        <>
          <ReportChart
            labels={rows.map((r) => r.label)}
            series={[{ label: "Completed expenses", values: rows.map((r) => r.total), color: "chart-1" }]}
            ariaLabel={`Completed expenses by category, ${label}`}
          />
          <div className="overflow-hidden rounded-md border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Category</TableHead>
                  <TableHead className="text-right">Expenses</TableHead>
                  <TableHead className="text-right">Amount</TableHead>
                  <TableHead className="hidden text-right md:table-cell">Share</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((r) => (
                  <TableRow key={r.category}>
                    <TableCell className="font-medium">{r.label}</TableCell>
                    <TableCell className="text-right tabular-nums">{r.count}</TableCell>
                    <TableCell className="text-right tabular-nums">{formatMoney(r.total)}</TableCell>
                    <TableCell className="hidden text-right tabular-nums md:table-cell">{percent(r.total, total)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
              <TableFooter>
                <TableRow className="font-semibold">
                  <TableCell>Total</TableCell>
                  <TableCell className="text-right tabular-nums">{rows.reduce((t, r) => t + r.count, 0)}</TableCell>
                  <TableCell className="text-right tabular-nums">{formatMoney(total)}</TableCell>
                  <TableCell className="hidden md:table-cell" />
                </TableRow>
              </TableFooter>
            </Table>
          </div>
          <p className="text-sm text-muted-foreground">Includes shop overhead (expenses with no repair order). Pending and cancelled expenses are left out.</p>
        </>
      )}
    </SectionCard>
  )
}
