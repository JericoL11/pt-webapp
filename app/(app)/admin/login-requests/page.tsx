import type { Metadata } from "next"
import Link from "next/link"
import { Suspense } from "react"
import { z } from "zod"
import { FilterSubmit, ListFilters } from "@/components/layout/list-filters"
import { LoadMore } from "@/components/layout/load-more"
import { PageHeader } from "@/components/layout/page-header"
import { StatusCards } from "@/components/layout/status-cards"
import { PageSkeleton } from "@/components/layout/page-skeleton"
import { UrlDialog } from "@/components/layout/url-dialog"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { AddLoginWindow } from "@/features/employees/components/add-login-window"
import { LoginRequestsTable } from "@/features/employees/components/login-requests-table"
import { getEmployeeForLogin, listEmployeesWithoutLogin } from "@/features/employees/employees.queries"
import { rolesFor } from "@/lib/dal/permissions"
import { requireRole } from "@/lib/dal/user"
import { firstParam, limitParam, listHref, oneOf, LIST_PAGE_SIZE } from "@/lib/search-params"

export const metadata: Metadata = { title: "Login requests" }

const BASE = "/admin/login-requests"

async function LoginRequestsContent({ searchParams }: PageProps<"/admin/login-requests">) {
  await requireRole(rolesFor("employees.office.manage"))
  const sp = await searchParams
  const q = firstParam(sp.q)
  const type = oneOf(sp.type, ["office", "field"] as const)
  const limit = limitParam(sp.limit)
  const result = await listEmployeesWithoutLogin({ q, type, limit })

  // The window stays open after a save even though the person has left the list (it keeps the one-time password).
  const target = z.uuid().safeParse(firstParam(sp.employee))
  const employee = target.success ? await getEmployeeForLogin(target.data) : null
  const closeHref = listHref(BASE, { q, type }, limit ?? LIST_PAGE_SIZE)

  return (
    <>
      <PageHeader
        title="Login requests"
        description="Employees without a login: office staff and mechanics or helpers. Add one so they can sign in."
      />
      <ListFilters
        action={BASE}
        controls={
          <>
            <Input name="q" defaultValue={q} placeholder="Search name, number or job title" className="max-w-sm" aria-label="Search" />
            {/* The cards below choose the type; keep it here so Search does not drop it. */}
            <input type="hidden" name="type" value={type ?? ""} />
            <FilterSubmit icon="search">Search</FilterSubmit>
            {q || type ? <Button asChild variant="ghost"><Link href={BASE}>Clear</Link></Button> : null}
          </>
        }
      >
        <StatusCards
          path={BASE} params={{ q, type }} param="type" active={type} counts={result.counts}
          options={[{ value: "office", label: "Office" }, { value: "field", label: "Field" }]}
        />
        {result.rows.length === 0 ? (
          <p className="rounded-md border border-dashed p-8 text-center text-sm text-muted-foreground">
            {q || type ? "No employee matches." : "Everyone has a login."}
          </p>
        ) : (
          <LoginRequestsTable rows={result.rows} hrefFor={(id) => listHref(BASE, { q, type, employee: id }, limit ?? LIST_PAGE_SIZE)} />
        )}
        <LoadMore shown={result.rows.length} total={result.total} nextHref={listHref(BASE, { q, type }, result.rows.length + LIST_PAGE_SIZE)} />
      </ListFilters>

      {employee ? (
        <UrlDialog
          open closeHref={closeHref}
          title={`Add a login for ${employee.fullName}`}
          description={`${employee.employeeNo}. They sign in with this username and a temporary password.`}
        >
          <AddLoginWindow employee={employee} closeHref={closeHref} />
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
