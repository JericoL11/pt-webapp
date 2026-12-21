import type { Metadata } from "next"
import Link from "next/link"
import { Suspense } from "react"
import { Search, UserPlus } from "lucide-react"
import { ListPagination, listHref } from "@/components/layout/list-pagination"
import { SelectField } from "@/components/layout/select-field"
import { PageHeader } from "@/components/layout/page-header"
import { PageSkeleton } from "@/components/layout/page-skeleton"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { EmployeesTable } from "@/features/employees/components/employees-table"
import { listOfficeEmployees } from "@/features/employees/employees.queries"
import { rolesFor } from "@/lib/dal/permissions"
import { requireRole } from "@/lib/dal/user"
import { firstParam, oneOf, pageParam } from "@/lib/search-params"

export const metadata: Metadata = { title: "Employees" }

async function EmployeesContent({ searchParams }: PageProps<"/admin/employees">) {
  await requireRole(rolesFor("employees.office.manage"))
  const sp = await searchParams
  const q = firstParam(sp.q)
  const status = oneOf(sp.status, ["active", "inactive"] as const)
  const result = await listOfficeEmployees({ q, status, page: pageParam(sp.page) })

  return (
    <>
      <PageHeader
        title="Employees"
        description="Office staff and their logins. Mechanics and helpers are under Mechanics."
        actions={
          <Button asChild>
            <Link href="/admin/employees/new"><UserPlus /> Register employee</Link>
          </Button>
        }
      />
      <form className="flex flex-wrap items-center gap-2" role="search">
        <Input name="q" defaultValue={q} placeholder="Search name, number, email or username" className="max-w-sm" aria-label="Search" />
        <SelectField
          name="status" defaultValue={status ?? ""} className="w-40" aria-label="Status" emptyLabel="All statuses"
          options={[{ value: "active", label: "Active" }, { value: "inactive", label: "Inactive" }]}
        />
        <Button type="submit" variant="secondary"><Search /> Search</Button>
        {q || status ? <Button asChild variant="ghost"><Link href="/admin/employees">Clear</Link></Button> : null}
      </form>
      <EmployeesTable rows={result.rows} />
      <ListPagination
        page={result.page}
        pageCount={result.pageCount}
        total={result.total}
        hrefForPage={(p) => listHref("/admin/employees", { q, status }, p)}
      />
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
