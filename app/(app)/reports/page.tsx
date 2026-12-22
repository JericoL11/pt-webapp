import type { Metadata } from "next"
import Link from "next/link"
import { Suspense } from "react"
import { FilterSubmit, ListFilters } from "@/components/layout/list-filters"
import { PageHeader } from "@/components/layout/page-header"
import { PageSkeleton } from "@/components/layout/page-skeleton"
import { SelectField } from "@/components/layout/select-field"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import {
  CollectiblesSection, CustomersSection, ExcelButton, ExpensesSection, MechanicsSection, MonthlySection, WarrantySection,
} from "@/features/reports/components/report-sections"
import { formatMonth, MAX_PERIOD_MONTHS, periodLabel, resolvePeriod } from "@/features/reports/reports.schema"
import { rolesFor } from "@/lib/dal/permissions"
import { requireRole } from "@/lib/dal/user"
import { todayInManila } from "@/lib/dates"
import { firstParam } from "@/lib/search-params"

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

  return (
    <>
      <PageHeader
        title="Reports"
        description={`Profit, collectibles and workload for ${periodLabel(period)}. Only completed repair orders count.`}
        actions={<ExcelButton report="all" period={period} label="Download full report" />}
      />
      <ListFilters
        action="/reports"
        controls={
          <>
            <SelectField name="from" defaultValue={period.from} options={months} className="w-40" aria-label="From month" />
            <span className="text-sm text-muted-foreground">to</span>
            <SelectField name="to" defaultValue={period.to} options={months} className="w-40" aria-label="To month" />
            <FilterSubmit icon="filter">Show</FilterSubmit>
            {!isDefault ? <Button asChild variant="ghost"><Link href="/reports">Clear</Link></Button> : null}
          </>
        }
      >
        <Suspense fallback={<SectionSkeleton height="h-[34rem]" />}>
          <MonthlySection period={period} />
        </Suspense>
        <Suspense fallback={<SectionSkeleton />}>
          <CollectiblesSection period={period} />
        </Suspense>
        <Suspense fallback={<SectionSkeleton />}>
          <MechanicsSection period={period} />
        </Suspense>
        <Suspense fallback={<SectionSkeleton />}>
          <CustomersSection />
        </Suspense>
        <Suspense fallback={<SectionSkeleton />}>
          <WarrantySection period={period} />
        </Suspense>
        <Suspense fallback={<SectionSkeleton />}>
          <ExpensesSection period={period} />
        </Suspense>
      </ListFilters>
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
