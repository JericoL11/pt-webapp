import type { Metadata } from "next"
import Link from "next/link"
import { Suspense } from "react"
import { z } from "zod"
import { FilterSubmit, ListFilters } from "@/components/layout/list-filters"
import { LoadMore } from "@/components/layout/load-more"
import { PageHeader } from "@/components/layout/page-header"
import { PageSkeleton } from "@/components/layout/page-skeleton"
import { UrlDialog } from "@/components/layout/url-dialog"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { AddLoginWindow } from "@/features/employees/components/add-login-window"
import { LoginRequestsTable } from "@/features/employees/components/login-requests-table"
import { getOfficeEmployee, listEmployeesWithoutLogin } from "@/features/employees/employees.queries"
import { rolesFor } from "@/lib/dal/permissions"
import { requireRole } from "@/lib/dal/user"
import { firstParam, limitParam, listHref, LIST_PAGE_SIZE } from "@/lib/search-params"

export const metadata: Metadata = { title: "Login requests" }

const BASE = "/admin/login-requests"

async function LoginRequestsContent({ searchParams }: PageProps<"/admin/login-requests">) {
  await requireRole(rolesFor("employees.office.manage"))
  const sp = await searchParams
  const q = firstParam(sp.q)
  const limit = limitParam(sp.limit)
  const result = await listEmployeesWithoutLogin({ q, limit })

  // The window stays open after a save even though the person has left the list (it keeps the one-time password).
  const target = z.uuid().safeParse(firstParam(sp.employee))
  const employee = target.success ? await getOfficeEmployee(target.data) : null
  const closeHref = listHref(BASE, { q }, limit ?? LIST_PAGE_SIZE)

  return (
    <>
      <PageHeader
        title="Login requests"
        description="Office employees who were registered without a login. Add one so they can sign in."
      />
      <ListFilters
        action={BASE}
        controls={
          <>
            <Input name="q" defaultValue={q} placeholder="Search name, number or job title" className="max-w-sm" aria-label="Search" />
            <FilterSubmit icon="search">Search</FilterSubmit>
            {q ? <Button asChild variant="ghost"><Link href={BASE}>Clear</Link></Button> : null}
          </>
        }
      >
        {result.rows.length === 0 ? (
          <p className="rounded-md border border-dashed p-8 text-center text-sm text-muted-foreground">
            {q ? "No employee matches." : "Everyone has a login."}
          </p>
        ) : (
          <LoginRequestsTable rows={result.rows} hrefFor={(id) => listHref(BASE, { q, employee: id }, limit ?? LIST_PAGE_SIZE)} />
        )}
        <LoadMore shown={result.rows.length} total={result.total} nextHref={listHref(BASE, { q }, result.rows.length + LIST_PAGE_SIZE)} />
      </ListFilters>

      {employee ? (
        <UrlDialog
          open closeHref={closeHref}
          title={`Add a login for ${employee.firstName} ${employee.lastName}`}
          description={`${employee.employeeNo}. They sign in with this username and a temporary password.`}
        >
          <AddLoginWindow
            employee={{ id: employee.id, fullName: `${employee.firstName} ${employee.lastName}`, employeeNo: employee.employeeNo }}
            closeHref={closeHref}
          />
        </UrlDialog>
      ) : null}
    </>
  )
}

export default function LoginRequestsPage(props: PageProps<"/admin/login-requests">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <LoginRequestsContent {...props} />
    </Suspense>
  )
}
