import type { Metadata } from "next"
import Link from "next/link"
import { Suspense } from "react"
import { DateRangeField } from "@/components/layout/date-range-field"
import { DownloadButton } from "@/components/layout/download-button"
import { FilterSubmit, ListFilters } from "@/components/layout/list-filters"
import { PageHeader } from "@/components/layout/page-header"
import { PageSkeleton } from "@/components/layout/page-skeleton"
import { Button } from "@/components/ui/button"
import { UpdatesTable } from "@/features/system-updates/components/updates-table"
import { dateRange, updatesBetween } from "@/features/system-updates/updates"
import { rolesFor } from "@/lib/dal/permissions"
import { requireRole } from "@/lib/dal/user"
import { todayInManila } from "@/lib/dates"
import { firstParam } from "@/lib/search-params"

export const metadata: Metadata = { title: "System updates" }

const daysBefore = (today: string, n: number) => new Date(Date.parse(`${today}T00:00:00Z`) - n * 86_400_000).toISOString().slice(0, 10)

async function UpdatesContent({ searchParams }: PageProps<"/admin/updates">) {
  await requireRole(rolesFor("updates.view"))
  const sp = await searchParams
  const { from, to } = dateRange(firstParam(sp.from), firstParam(sp.to))
  const today = await todayInManila()
  const presets = [
    { label: "Today", from: today, to: today },
    { label: "Last 7 days", from: daysBefore(today, 6), to: today },
    { label: "Last 30 days", from: daysBefore(today, 29), to: today },
    { label: "This month", from: `${today.slice(0, 7)}-01`, to: today },
  ]
  return (
    <>
      <PageHeader
        title="System updates"
        description="Changes made to the existing features, with what the client asked for."
        actions={<DownloadButton href={from ? `/admin/updates/export?from=${from}&to=${to}` : "/admin/updates/export"} />}
      />
      <ListFilters
        action="/admin/updates"
        controls={
          <>
            <DateRangeField key={`${from}-${to}`} unit="day" fromName="from" toName="to" from={from ?? ""} to={to ?? ""} min="2026-01-01" max={today} presets={presets} />
            <FilterSubmit>Search</FilterSubmit>
            {from ? <Button asChild variant="ghost"><Link href="/admin/updates">Clear</Link></Button> : null}
          </>
        }
      >
        <UpdatesTable rows={updatesBetween({ from, to })} />
      </ListFilters>
    </>
  )
}

export default function UpdatesPage(props: PageProps<"/admin/updates">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <UpdatesContent {...props} />
    </Suspense>
  )
}
