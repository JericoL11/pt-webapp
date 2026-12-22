import type { Metadata } from "next"
import Link from "next/link"
import { Suspense } from "react"
import { UserPlus } from "lucide-react"
import { FilterSubmit, ListFilters } from "@/components/layout/list-filters"
import { LoadMore } from "@/components/layout/load-more"
import { SelectField } from "@/components/layout/select-field"
import { PageHeader } from "@/components/layout/page-header"
import { PageSkeleton } from "@/components/layout/page-skeleton"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { EmployeesTable } from "@/features/employees/components/employees-table"
import { listEmployees } from "@/features/employees/employees.queries"
import { rolesFor } from "@/lib/dal/permissions"
import { requireRole } from "@/lib/dal/user"
import { firstParam, oneOf, limitParam, listHref, LIST_PAGE_SIZE } from "@/lib/search-params"

export const metadata: Metadata = { title: "Employees" }

async function EmployeesContent({ searchParams }: PageProps<"/admin/employees">) {
  await requireRole(rolesFor("employees.office.manage"))
  const sp = await searchParams
  const q = firstParam(sp.q)
  const status = oneOf(sp.status, ["active", "inactive"] as const)
  const type = oneOf(sp.type, ["office", "field"] as const)
  const result = await listEmployees({ q, status, type, limit: limitParam(sp.limit) })

  return (
    <>
      <PageHeader
        title="Employees"
        description="Everyone who works here: office staff with their logins, and mechanics and helpers, who do not sign in."
        actions={
          <Button asChild>
            <Link href="/admin/employees/new"><UserPlus /> Register employee</Link>
          </Button>
        }
      />
      <ListFilters
        action="/admin/employees"
        controls={
          <>
            <Input name="q" defaultValue={q} placeholder="Search name, number, email or username" className="max-w-sm" aria-label="Search" />
            <SelectField
              name="type" defaultValue={type ?? ""} className="w-40" aria-label="Type" emptyLabel="All types"
              options={[{ value: "office", label: "Office" }, { value: "field", label: "Field" }]}
            />
            <SelectField
              name="status" defaultValue={status ?? ""} className="w-40" aria-label="Status" emptyLabel="All statuses"
              options={[{ value: "active", label: "Active" }, { value: "inactive", label: "Inactive" }]}
            />
            <FilterSubmit icon="search">Search</FilterSubmit>
            {q || status || type ? <Button asChild variant="ghost"><Link href="/admin/employees">Clear</Link></Button> : null}
          </>
        }
      >
        <EmployeesTable rows={result.rows} />
        <LoadMore shown={result.rows.length} total={result.total} nextHref={listHref("/admin/employees", { q, status, type }, result.rows.length + LIST_PAGE_SIZE)} />
      </ListFilters>
    </>
  )
}

export default function EmployeesPage(props: PageProps<"/admin/employees">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <EmployeesContent {...props} />
    </Suspense>
  )
}
