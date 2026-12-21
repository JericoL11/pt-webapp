import type { Metadata } from "next"
import Link from "next/link"
import { Suspense } from "react"
import { Filter } from "lucide-react"
import { ListPagination, listHref } from "@/components/layout/list-pagination"
import { SelectField } from "@/components/layout/select-field"
import { PageHeader } from "@/components/layout/page-header"
import { PageSkeleton } from "@/components/layout/page-skeleton"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { ActivityTimeline } from "@/features/audit/activity-timeline"
import { listAuditLogs, listAuditTables } from "@/features/audit/audit.queries"
import { rolesFor } from "@/lib/dal/permissions"
import { requireRole } from "@/lib/dal/user"
import { oneOf, pageParam } from "@/lib/search-params"

export const metadata: Metadata = { title: "Transaction logs" }

const ACTIONS = ["create", "update", "status_change", "delete"] as const
const ACTION_LABEL = { create: "Created", update: "Updated", status_change: "Status changed", delete: "Deleted" } as const

async function AuditContent({ searchParams }: PageProps<"/admin/audit-logs">) {
  await requireRole(rolesFor("auditLogs.view"))
  const sp = await searchParams
  const tables = await listAuditTables()
  const table = oneOf(sp.table, tables)
  const action = oneOf(sp.action, ACTIONS)
  const result = await listAuditLogs({ table, action, page: pageParam(sp.page) })

  return (
    <>
      <PageHeader
        title="Transaction logs"
        description="Every create, change, status change and delete across the app. Entries cannot be edited or removed."
      />
      <form className="flex flex-wrap items-center gap-2">
        <SelectField
          name="table" defaultValue={table ?? ""} className="w-48" aria-label="Table" emptyLabel="All tables"
          options={tables.map((t) => ({ value: t, label: t }))}
        />
        <SelectField
          name="action" defaultValue={action ?? ""} className="w-44" aria-label="Action" emptyLabel="All actions"
          options={ACTIONS.map((a) => ({ value: a, label: ACTION_LABEL[a] }))}
        />
        <Button type="submit" variant="secondary"><Filter /> Filter</Button>
        {table || action ? <Button asChild variant="ghost"><Link href="/admin/audit-logs">Clear</Link></Button> : null}
      </form>
      <Card>
        <CardContent>
          <ActivityTimeline entries={result.entries} showRecord />
        </CardContent>
      </Card>
      <ListPagination
        page={result.page}
        pageCount={result.pageCount}
        total={result.total}
        hrefForPage={(p) => listHref("/admin/audit-logs", { table, action }, p)}
      />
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
