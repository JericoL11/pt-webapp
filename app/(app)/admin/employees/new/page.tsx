import type { Metadata } from "next"
import { Suspense } from "react"
import { PageBreadcrumb } from "@/components/layout/page-breadcrumb"
import { PageHeader } from "@/components/layout/page-header"
import { PageSkeleton } from "@/components/layout/page-skeleton"
import { RegisterEmployeeForm } from "@/features/employees/components/employee-form"
import { nextOfficeNumber } from "@/features/employees/employees.queries"
import { rolesFor } from "@/lib/dal/permissions"
import { requireRole } from "@/lib/dal/user"

export const metadata: Metadata = { title: "Register employee" }

async function RegisterContent() {
  await requireRole(rolesFor("employees.office.manage"))
  const nextNumber = await nextOfficeNumber()
  return (
    <>
      <PageBreadcrumb items={[{ label: "Employees", href: "/admin/employees" }, { label: "Register employee" }]} />
      <PageHeader
        title="Register employee"
        description="Add an office employee and, if they will sign in, create their login in the same step."
      />
      <RegisterEmployeeForm nextNumber={nextNumber} />
    </>
  )
}

export default function RegisterEmployeePage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <RegisterContent />
    </Suspense>
  )
}
