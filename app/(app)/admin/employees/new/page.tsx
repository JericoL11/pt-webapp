import type { Metadata } from "next"
import { Suspense } from "react"
import { PageHeader } from "@/components/layout/page-header"
import { PageSkeleton } from "@/components/layout/page-skeleton"
import { RegisterEmployeeForm } from "@/features/employees/components/employee-form"
import { rolesFor } from "@/lib/dal/permissions"
import { requireRole } from "@/lib/dal/user"

export const metadata: Metadata = { title: "Register employee" }

async function RegisterContent() {
  await requireRole(rolesFor("employees.office.manage"))
  return (
    <>
      <PageHeader
        title="Register employee"
        description="Add an office employee and, if they will sign in, create their login in the same step."
      />
      <RegisterEmployeeForm />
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
