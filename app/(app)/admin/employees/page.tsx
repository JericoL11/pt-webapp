import type { Metadata } from "next"
import Link from "next/link"
import { Suspense } from "react"
import { UserPlus } from "lucide-react"
import { PageHeader } from "@/components/layout/page-header"
import { PageSkeleton } from "@/components/layout/page-skeleton"
import { Button } from "@/components/ui/button"
import { EmployeesTable } from "@/features/employees/components/employees-table"
import { listEmployees } from "@/features/employees/employees.queries"
import { rolesFor } from "@/lib/dal/permissions"
import { requireRole } from "@/lib/dal/user"

export const metadata: Metadata = { title: "Employees" }

async function EmployeesContent() {
  await requireRole(rolesFor("employees.office.manage"))
  const result = await listEmployees()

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
      <EmployeesTable rows={result.rows} />
    </>
  )
}

export default function EmployeesPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <EmployeesContent />
    </Suspense>
  )
}
