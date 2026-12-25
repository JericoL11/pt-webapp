import type { Metadata } from "next"
import Link from "next/link"
import { Suspense } from "react"
import { UserPlus } from "lucide-react"
import { PageHeader } from "@/components/layout/page-header"
import { PageSkeleton } from "@/components/layout/page-skeleton"
import { UrlDialog } from "@/components/layout/url-dialog"
import { Button } from "@/components/ui/button"
import { EmployeesTable } from "@/features/employees/components/employees-table"
import { listEmployees, nextOfficeNumber } from "@/features/employees/employees.queries"
import { rolesFor } from "@/lib/dal/permissions"
import { RegisterEmployeeForm } from "@/features/employees/components/employee-form"
import { requireRole } from "@/lib/dal/user"
import { firstParam } from "@/lib/search-params"

export const metadata: Metadata = { title: "Employees" }

async function EmployeesContent({ searchParams }: PageProps<"/admin/employees">) {
  await requireRole(rolesFor("employees.office.manage"))
  const result = await listEmployees()

  // The create window lives in the URL (?new=1).
  const adding = firstParam((await searchParams).new) === "1"
  const nextNumber = adding ? await nextOfficeNumber() : 0

  return (
    <>
      <PageHeader
        title="Employees"
        description="Everyone who works here: office staff with their logins, and mechanics and helpers, who do not sign in."
        actions={
          <Button asChild>
            <Link href="/admin/employees?new=1" scroll={false}><UserPlus /> Register employee</Link>
          </Button>
        }
      />
      <EmployeesTable rows={result.rows} />
      <UrlDialog open={adding} closeHref="/admin/employees" title="Register employee" description="Add an office employee and, if they will sign in, create their login in the same step.">
        {adding ? <RegisterEmployeeForm nextNumber={nextNumber} /> : null}
      </UrlDialog>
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
