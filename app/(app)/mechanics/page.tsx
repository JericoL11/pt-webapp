import type { Metadata } from "next"
import Link from "next/link"
import { Suspense } from "react"
import { Plus } from "lucide-react"
import { FilterSubmit, ListFilters } from "@/components/layout/list-filters"
import { LoadMore } from "@/components/layout/load-more"
import { PageHeader } from "@/components/layout/page-header"
import { StatusCards } from "@/components/layout/status-cards"
import { PageSkeleton } from "@/components/layout/page-skeleton"
import { SelectField } from "@/components/layout/select-field"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { MechanicsTable } from "@/features/mechanics/components/mechanics-table"
import { listMechanics } from "@/features/mechanics/mechanics.queries"
import { POSITION_LABELS, POSITION_VALUES } from "@/features/mechanics/mechanics.schema"
import { rolesFor } from "@/lib/dal/permissions"
import { requireRole } from "@/lib/dal/user"
import { firstParam, oneOf, limitParam, listHref, LIST_PAGE_SIZE } from "@/lib/search-params"

export const metadata: Metadata = { title: "Mechanics" }

async function MechanicsContent({ searchParams }: PageProps<"/mechanics">) {
  await requireRole(rolesFor("mechanics.view"))
  const sp = await searchParams
  const q = firstParam(sp.q)
  const position = oneOf(sp.position, POSITION_VALUES)
  const status = oneOf(sp.status, ["active", "inactive"] as const)
  const result = await listMechanics({ q, position, status, limit: limitParam(sp.limit) })

  return (
    <>
      <PageHeader
        title="Mechanics"
        description="Mechanics and helpers who work on repair orders. They do not sign in to the app."
        actions={
          result.canManage ? (
            <Button asChild>
              <Link href="/mechanics/new"><Plus /> Add mechanic</Link>
            </Button>
          ) : null
        }
      />
      <ListFilters
        action="/mechanics"
        controls={
          <>
            <Input name="q" defaultValue={q} placeholder="Search name, number or phone" className="max-w-sm" aria-label="Search" />
            <SelectField
              name="position" defaultValue={position ?? ""} className="w-44" aria-label="Position" emptyLabel="All positions"
              options={POSITION_VALUES.map((p) => ({ value: p, label: POSITION_LABELS[p] }))}
            />
            {/* The cards above the table choose the status; keep it here so Search does not drop it. */}
            <input type="hidden" name="status" value={status ?? ""} />
            <FilterSubmit icon="search">Search</FilterSubmit>
            {q || position || status ? <Button asChild variant="ghost"><Link href="/mechanics">Clear</Link></Button> : null}
          </>
        }
      >
        <StatusCards
          path="/mechanics" params={{ q, position, status }} active={status} counts={result.counts}
          options={[{ value: "active", label: "Active" }, { value: "inactive", label: "Inactive" }]}
        />
        <MechanicsTable rows={result.rows} canManage={result.canManage} />
        <LoadMore shown={result.rows.length} total={result.total} nextHref={listHref("/mechanics", { q, position, status }, result.rows.length + LIST_PAGE_SIZE)} />
      </ListFilters>
    </>
  )
}

export default function MechanicsPage(props: PageProps<"/mechanics">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <MechanicsContent {...props} />
    </Suspense>
  )
}
