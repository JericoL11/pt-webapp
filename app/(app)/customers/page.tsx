import type { Metadata } from "next"
import Link from "next/link"
import { Suspense } from "react"
import { Plus } from "lucide-react"
import { FilterSubmit, ListFilters } from "@/components/layout/list-filters"
import { LoadMore } from "@/components/layout/load-more"
import { PageHeader } from "@/components/layout/page-header"
import { StatusCards } from "@/components/layout/status-cards"
import { PageSkeleton } from "@/components/layout/page-skeleton"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { CustomersTable } from "@/features/customers/components/customers-table"
import { listCustomers } from "@/features/customers/customers.queries"
import { rolesFor } from "@/lib/dal/permissions"
import { requireRole } from "@/lib/dal/user"
import { firstParam, oneOf, limitParam, listHref, LIST_PAGE_SIZE } from "@/lib/search-params"

export const metadata: Metadata = { title: "Customers" }

async function CustomersContent({ searchParams }: PageProps<"/customers">) {
  await requireRole(rolesFor("customers.view"))
  const sp = await searchParams
  const q = firstParam(sp.q)
  const vip = oneOf(sp.vip, ["vip", "regular"] as const)
  const result = await listCustomers({ q, vip, limit: limitParam(sp.limit) })

  return (
    <>
      <PageHeader
        title="Customers"
        description="The companies and people you service, with their trucks and equipment."
        actions={
          result.canEdit ? (
            <Button asChild>
              <Link href="/customers/new"><Plus /> Add customer</Link>
            </Button>
          ) : null
        }
      />
      <ListFilters
        action="/customers"
        controls={
          <>
            <Input name="q" defaultValue={q} placeholder="Search name, contact, phone or plate" className="max-w-sm" aria-label="Search" />
            {/* The cards above the table choose the vip; keep it here so Search does not drop it. */}
            <input type="hidden" name="vip" value={vip ?? ""} />
            <FilterSubmit icon="search">Search</FilterSubmit>
            {q || vip ? <Button asChild variant="ghost"><Link href="/customers">Clear</Link></Button> : null}
          </>
        }
      >
        <StatusCards
          path="/customers" params={{ q, vip }} param="vip" active={vip} counts={result.counts}
          options={[{ value: "vip", label: "VIP" }, { value: "regular", label: "Regular" }]}
        />
        <CustomersTable rows={result.rows} />
        <LoadMore shown={result.rows.length} total={result.total} nextHref={listHref("/customers", { q, vip }, result.rows.length + LIST_PAGE_SIZE)} />
      </ListFilters>
    </>
  )
}

export default function CustomersPage(props: PageProps<"/customers">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <CustomersContent {...props} />
    </Suspense>
  )
}
