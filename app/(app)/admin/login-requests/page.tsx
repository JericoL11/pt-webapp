import type { Metadata } from "next"
import { Suspense } from "react"
import { z } from "zod"
import { PageHeader } from "@/components/layout/page-header"
import { PageSkeleton } from "@/components/layout/page-skeleton"
import { UrlDialog } from "@/components/layout/url-dialog"
import { AddLoginWindow } from "@/features/employees/components/add-login-window"
import { LoginRequestsTable } from "@/features/employees/components/login-requests-table"
import { getEmployeeForLogin, listEmployeesWithoutLogin } from "@/features/employees/employees.queries"
import { rolesFor } from "@/lib/dal/permissions"
import { requireRole } from "@/lib/dal/user"
import { firstParam } from "@/lib/search-params"

export const metadata: Metadata = { title: "Login requests" }

const BASE = "/admin/login-requests"

async function LoginRequestsContent({ searchParams }: PageProps<"/admin/login-requests">) {
  await requireRole(rolesFor("employees.office.manage"))
  const sp = await searchParams
  const result = await listEmployeesWithoutLogin()

  // The window stays open after a save even though the person has left the list (it keeps the one-time password).
  const target = z.uuid().safeParse(firstParam(sp.employee))
  const employee = target.success ? await getEmployeeForLogin(target.data) : null

  return (
    <>
      <PageHeader
        title="Login requests"
        description="Employees without a login: office staff and mechanics or helpers. Add one so they can sign in."
      />
      <LoginRequestsTable rows={result.rows} />

      {employee ? (
        <UrlDialog
          open closeHref={BASE}
          title={`Add a login for ${employee.fullName}`}
          description={`${employee.employeeNo}. They sign in with this username and a temporary password.`}
        >
          <AddLoginWindow employee={employee} closeHref={BASE} />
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
