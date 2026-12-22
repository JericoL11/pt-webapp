import Link from "next/link"
import { BarChart3, Coins, Download, ShieldCheck, Users, Wallet, Wrench } from "lucide-react"
import { ReportChart } from "@/components/layout/report-chart"
import { SectionCard } from "@/components/layout/section-card"
import { StatusBadge } from "@/components/layout/status-badge"
import { VipBadge } from "@/components/layout/vip-badge"
import { Button } from "@/components/ui/button"
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { formatDate, formatMoney } from "@/lib/format"
import {
  getCollectibles, getCustomerRevenue, getMechanicJobs, getMonthlyPnl, getWarrantySummary, listReportExpenses, totalsByCategory,
} from "../reports.queries"
import { AGING_BUCKETS, formatMonth, periodLabel, type ExportReport, type ReportPeriod } from "../reports.schema"

const EMPTY = "rounded-md border border-dashed p-8 text-center text-sm text-muted-foreground"

/** "Excel" button of a section: a plain link, because the route answers with a file (no page change, no prefetch). */
export function ExcelButton({ report, period, label = "Excel" }: { report: ExportReport; period: ReportPeriod; label?: string }) {
  return (
    <Button asChild variant="secondary" size="sm">
      <a href={`/reports/export/${report}?from=${period.from}&to=${period.to}`} download>
        <Download /> {label}
      </a>
    </Button>
  )
}

function Tile({ label, value, hint, negative }: { label: string; value: string; hint?: string; negative?: boolean }) {
  return (
    <div className="rounded-md border bg-card p-4">
      <p className="text-sm font-semibold text-primary">{label}</p>
      <p className={`mt-1 text-2xl font-semibold tabular-nums tracking-tight ${negative ? "text-destructive" : ""}`}>{value}</p>
      {hint ? <p className="mt-1 text-sm text-muted-foreground">{hint}</p> : null}
    </div>
  )
}

const percent = (part: number, whole: number) => (whole === 0 ? "—" : `${((part / whole) * 100).toFixed(1)}%`)

/** The headline tiles, the chart and the table of the Monthly P&L. */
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
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Tile label="Total quotation" value={formatMoney(quotation)} hint={`${orders} completed ${orders === 1 ? "order" : "orders"}`} />
        <Tile label="Profit" value={formatMoney(profit)} hint={`${percent(profit, quotation)} of the quotation`} negative={profit < 0} />
        <Tile label="Shop overhead" value={formatMoney(overhead)} hint="Expenses with no repair order" />
        <Tile label="Net profit" value={formatMoney(net)} hint="Profit minus overhead" negative={net < 0} />
      </div>

      <SectionCard title="Monthly profit and loss" icon={BarChart3} actions={<ExcelButton report="monthly-pnl" period={period} />}>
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

/** Completed orders that still have a balance, grouped by how long they have waited. */
export async function CollectiblesSection({ period }: { period: ReportPeriod }) {
  const rows = await getCollectibles()
  const balance = rows.reduce((total, r) => total + r.balance, 0)
  const byBucket = AGING_BUCKETS.map((bucket) => ({
    bucket,
    count: rows.filter((r) => r.aging === bucket).length,
    total: rows.filter((r) => r.aging === bucket).reduce((t, r) => t + r.balance, 0),
  }))

  return (
    <SectionCard title="Collectibles" icon={Wallet} actions={<ExcelButton report="collectibles" period={period} />}>
      {rows.length === 0 ? (
        <p className={EMPTY}>Nothing to collect. Every completed repair order is paid.</p>
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
            <Tile label="Still to collect" value={formatMoney(balance)} hint={`${rows.length} ${rows.length === 1 ? "order" : "orders"}`} />
            {byBucket.map((b) => (
              <Tile key={b.bucket} label={b.bucket} value={formatMoney(b.total)} hint={`${b.count} ${b.count === 1 ? "order" : "orders"}`} />
            ))}
          </div>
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
                {rows.map((r) => (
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
          <p className="text-sm text-muted-foreground">Shown as of today, whatever the period above. Days are counted from the order&apos;s date.</p>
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

/** Revenue and profit per customer, biggest first (top 15). */
export async function CustomersSection() {
  const all = await getCustomerRevenue()
  const rows = all.slice(0, 15)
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
    <SectionCard title="Expenses by category" icon={Coins} actions={<ExcelButton report="expenses" period={period} />}>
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
