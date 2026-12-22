import type { Metadata } from "next"
import Link from "next/link"
import { Suspense } from "react"
import {  } from "lucide-react"
import { FilterSubmit, ListFilters } from "@/components/layout/list-filters"
import { LoadMore } from "@/components/layout/load-more"
import { SelectField } from "@/components/layout/select-field"
import { PageHeader } from "@/components/layout/page-header"
import { StatusCards } from "@/components/layout/status-cards"
import { PageSkeleton } from "@/components/layout/page-skeleton"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { ActivityTimeline } from "@/features/audit/activity-timeline"
import { listAuditLogs, listAuditTables } from "@/features/audit/audit.queries"
import { rolesFor } from "@/lib/dal/permissions"
import { requireRole } from "@/lib/dal/user"
import { oneOf, limitParam, listHref, LIST_PAGE_SIZE } from "@/lib/search-params"

export const metadata: Metadata = { title: "Transaction logs" }

const ACTIONS = ["create", "update", "status_change", "delete"] as const
const ACTION_LABEL = { create: "Created", update: "Updated", status_change: "Status changed", delete: "Deleted" } as const

async function AuditContent({ searchParams }: PageProps<"/admin/audit-logs">) {
  await requireRole(rolesFor("auditLogs.view"))
  const sp = await searchParams
  const tables = await listAuditTables()
  const table = oneOf(sp.table, tables)
  const action = oneOf(sp.action, ACTIONS)
  const result = await listAuditLogs({ table, action, limit: limitParam(sp.limit) })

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
              name="table" defaultValue={table ?? ""} className="w-48" aria-label="Table" emptyLabel="All tables"
              options={tables.map((t) => ({ value: t, label: t }))}
            />
            {/* The cards above the log choose the action; keep it here so Filter does not drop it. */}
            <input type="hidden" name="action" value={action ?? ""} />
            <FilterSubmit icon="filter">Filter</FilterSubmit>
            {table || action ? <Button asChild variant="ghost"><Link href="/admin/audit-logs">Clear</Link></Button> : null}
          </>
        }
      >
        <StatusCards
          path="/admin/audit-logs" params={{ table, action }} param="action" active={action} counts={result.counts}
          options={ACTIONS.map((a) => ({ value: a, label: ACTION_LABEL[a] }))}
        />
        <Card>
          <CardContent>
            <ActivityTimeline entries={result.entries} showRecord />
          </CardContent>
        </Card>
        <LoadMore shown={result.entries.length} total={result.total} nextHref={listHref("/admin/audit-logs", { table, action }, result.entries.length + LIST_PAGE_SIZE)} />
      </ListFilters>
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
