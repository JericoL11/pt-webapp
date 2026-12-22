import type { Metadata } from "next"
import Link from "next/link"
import { Info } from "lucide-react"
import { Suspense } from "react"
import { ListFilters } from "@/components/layout/list-filters"
import { PageHeader } from "@/components/layout/page-header"
import { PageSkeleton } from "@/components/layout/page-skeleton"
import { DateRangeField } from "@/components/layout/date-range-field"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { ExportMenu } from "@/features/reports/components/export-menu"
import {
  CollectiblesSection, CustomersSection, ExpensesSection, MechanicsSection, MonthlySection, ReportTiles, RepairOrdersSection, WarrantySection,
} from "@/features/reports/components/report-sections"
import { formatMonth, MAX_PERIOD_MONTHS, periodLabel, AGING_FILTERS, periodPresets, REPORT_TABS, resolvePeriod } from "@/features/reports/reports.schema"
import { rolesFor } from "@/lib/dal/permissions"
import { requireRole } from "@/lib/dal/user"
import { todayInManila } from "@/lib/dates"
import { firstParam, listHref, oneOf } from "@/lib/search-params"

export const metadata: Metadata = { title: "Reports" }

/** The months a person can choose, newest first: the current month and the 35 before it. */
function monthOptions(today: string) {
  const [year, month] = today.split("-").map(Number)
  return Array.from({ length: MAX_PERIOD_MONTHS }, (_, i) => {
    const index = year * 12 + (month - 1) - i
    const value = `${Math.floor(index / 12)}-${String((index % 12) + 1).padStart(2, "0")}`
    return { value, label: formatMonth(`${value}-01`) }
  })
}

function SectionSkeleton({ height = "h-64" }: { height?: string }) {
  return <Skeleton className={`${height} w-full`} />
}

async function ReportsContent({ searchParams }: PageProps<"/reports">) {
  await requireRole(rolesFor("reports.view"))
  const sp = await searchParams
  const today = await todayInManila()
  const period = resolvePeriod({ from: firstParam(sp.from), to: firstParam(sp.to) }, today)
  const months = monthOptions(today)
  const isDefault = !firstParam(sp.from) && !firstParam(sp.to)
  const tab = oneOf(sp.tab, REPORT_TABS.map((t) => t.value)) ?? "profit"
  const presets = periodPresets(today)
  const href = (params: { from?: string; to?: string; tab?: string }) => listHref("/reports", { from: params.from, to: params.to, tab: params.tab === "profit" ? undefined : params.tab })

  const current = REPORT_TABS.find((t) => t.value === tab) ?? REPORT_TABS[0]

  // The open tab's content.
  const section = (
    <>
      {tab === "profit" ? (
        <Suspense fallback={<SectionSkeleton height="h-[34rem]" />}>
          <MonthlySection period={period} />
        </Suspense>
      ) : null}
      {tab === "repair-orders" ? (
        <Suspense fallback={<SectionSkeleton />}>
          <RepairOrdersSection period={period} />
        </Suspense>
      ) : null}
      {tab === "collectibles" ? (
        <Suspense fallback={<SectionSkeleton />}>
          <CollectiblesSection
            aging={oneOf(sp.aging, AGING_FILTERS.map((a) => a.value))}
            agingHref={(value) => listHref("/reports", { tab: "collectibles", aging: value })}
          />
        </Suspense>
      ) : null}
      {tab === "mechanics" ? (
        <Suspense fallback={<SectionSkeleton />}>
          <MechanicsSection period={period} />
        </Suspense>
      ) : null}
      {tab === "customers" ? (
        <Suspense fallback={<SectionSkeleton />}>
          <CustomersSection />
        </Suspense>
      ) : null}
      {tab === "warranty" ? (
        <Suspense fallback={<SectionSkeleton />}>
          <WarrantySection period={period} />
        </Suspense>
      ) : null}
      {tab === "expenses" ? (
        <Suspense fallback={<SectionSkeleton />}>
          <ExpensesSection period={period} />
        </Suspense>
      ) : null}
    </>
  )

  return (
    <>
      {/* The sidebar's Reports list chooses the report (`?tab=`), so the title says which one is open. The sidebar links carry the months chosen. */}
      <PageHeader
        title={current.label}
        description={
          current.usesPeriod
            ? `Report for ${periodLabel(period)}. Only completed repair orders count.`
            : "Not tied to a date range."
        }
        actions={<ExportMenu report={tab === "profit" ? "monthly-pnl" : tab} period={period} periodText={periodLabel(period)} aging={tab === "collectibles" ? oneOf(sp.aging, AGING_FILTERS.map((a) => a.value)) : undefined} />}
      />
      {current.usesPeriod ? (
        <ListFilters
          action="/reports"
          controls={
            <>
              {/* The tab is kept, so choosing months does not jump back to Profit and loss. */}
              <input type="hidden" name="tab" value={tab === "profit" ? "" : tab} />
              <DateRangeField
                key={`${period.from}-${period.to}`} fromName="from" toName="to" from={period.from} to={period.to}
                min={months[months.length - 1].value} max={months[0].value} aria-label="Report period"
                presets={presets.map((p) => ({ label: p.label, from: p.period.from, to: p.period.to }))}
              />
              {!isDefault ? <Button asChild variant="ghost"><Link href={href({ tab })}>Clear</Link></Button> : null}
            </>
          }
        >
          <Suspense fallback={<SectionSkeleton height="h-28" />}>
            <ReportTiles period={period} />
          </Suspense>
          {section}
        </ListFilters>
      ) : (
        <>
          <p className="flex items-start gap-2 rounded-md border bg-muted/40 p-3 text-sm text-muted-foreground">
            <Info className="mt-0.5 size-4 shrink-0" aria-hidden />
            <span><span className="font-semibold text-foreground">Not tied to a date range.</span> {"note" in current ? current.note : ""}</span>
          </p>
          {section}
        </>
      )}
    </>
  )
}

export default function ReportsPage(props: PageProps<"/reports">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <ReportsContent {...props} />
    </Suspense>
  )
}
