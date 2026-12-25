import type { Metadata } from "next"
import Link from "next/link"
import { Suspense } from "react"
import { z } from "zod"
import { DateRangeField } from "@/components/layout/date-range-field"
import { FilterSubmit, ListFilters } from "@/components/layout/list-filters"
import { PageHeader } from "@/components/layout/page-header"
import { PageSkeleton } from "@/components/layout/page-skeleton"
import { SelectField } from "@/components/layout/select-field"
import { UrlDialog } from "@/components/layout/url-dialog"
import { Button } from "@/components/ui/button"
import { ActivityTimeline } from "@/features/audit/activity-timeline"
import { MODULE_LABELS } from "@/features/audit/audit.labels"
import { auditListParams, getAuditEntry, pageAuditLogs } from "@/features/audit/audit.queries"
import { AuditTable } from "@/features/audit/audit-table"
import { todayInManila } from "@/lib/dates"
import { rolesFor } from "@/lib/dal/permissions"
import { requireRole } from "@/lib/dal/user"
import { LIST_PAGE_SIZE, firstParam, listParamsHref, oneOf } from "@/lib/search-params"

export const metadata: Metadata = { title: "Transaction logs" }

const MODULES = Object.keys(MODULE_LABELS)
/** A real calendar day (2026-02-30 is not), else undefined. */
const day = (value: string | undefined) => (value && z.iso.date().safeParse(value).success ? value : undefined)
const daysBefore = (today: string, n: number) => new Date(Date.parse(`${today}T00:00:00Z`) - n * 86_400_000).toISOString().slice(0, 10)

async function AuditContent({ searchParams }: PageProps<"/admin/audit-logs">) {
  await requireRole(rolesFor("auditLogs.view"))
  const sp = await searchParams
  const params = auditListParams(sp)
  const table = oneOf(sp.table, MODULES)
  const first = day(firstParam(sp.from))
  const second = day(firstParam(sp.to))
  // Both days or none; typed the wrong way round, they are swapped.
  const [from, to] = first && second ? [first, second].sort() : [undefined, undefined]
  const entryId = Number(firstParam(sp.entry))

  const [result, entry, today] = await Promise.all([
    pageAuditLogs(params, { table, from, to }),
    Number.isInteger(entryId) && entryId > 0 ? getAuditEntry(entryId) : null,
    todayInManila(),
  ])
  const closeHref = listParamsHref(result.paging.path, result.paging, result.paging.extra)
  const presets = [
    { label: "Today", from: today, to: today },
    { label: "Last 7 days", from: daysBefore(today, 6), to: today },
    { label: "Last 30 days", from: daysBefore(today, 29), to: today },
    { label: "This month", from: `${today.slice(0, 7)}-01`, to: today },
  ]

  return (
    <>
      <PageHeader
        title="Transaction logs"
        description="Every create, change, status change and delete across the app. Entries cannot be edited or removed."
      />
      <ListFilters
        action="/admin/audit-logs"
        controls={
          <>
            <SelectField
              key={table ?? "all"} name="table" defaultValue={table ?? ""} className="w-56" aria-label="Module" emptyLabel="All modules"
              options={MODULES.map((t) => ({ value: t, label: MODULE_LABELS[t] }))}
            />
            <DateRangeField
              key={`${from}-${to}`} unit="day" fromName="from" toName="to" from={from ?? ""} to={to ?? ""}
              min="2026-01-01" max={today} presets={presets}
            />
            {/* The table's own search, card and page size stay when the filter is sent. */}
            {params.q ? <input type="hidden" name="q" value={params.q} /> : null}
            {params.card ? <input type="hidden" name="status" value={params.card} /> : null}
            {params.size !== LIST_PAGE_SIZE ? <input type="hidden" name="size" value={params.size} /> : null}
            <FilterSubmit icon="filter">Filter</FilterSubmit>
            {table || from ? <Button asChild variant="ghost"><Link href="/admin/audit-logs">Clear</Link></Button> : null}
          </>
        }
      >
        <AuditTable rows={result.rows} paging={result.paging} />
      </ListFilters>
      <UrlDialog open={Boolean(entry)} closeHref={closeHref} title={entry ? `${MODULE_LABELS[entry.tableName] ?? entry.tableName}: changes` : "Changes"}>
        {entry ? <ActivityTimeline entries={[entry]} expanded /> : null}
      </UrlDialog>
    </>
  )
}

export default function AuditLogsPage(props: PageProps<"/admin/audit-logs">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <AuditContent {...props} />
    </Suspense>
  )
}
