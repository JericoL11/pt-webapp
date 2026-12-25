import type { Metadata } from "next"
import { notFound } from "next/navigation"
import { Suspense } from "react"
import { z } from "zod"
import { PageBreadcrumb } from "@/components/layout/page-breadcrumb"
import { PageHeader } from "@/components/layout/page-header"
import { PageSkeleton } from "@/components/layout/page-skeleton"
import { EditEmployeeForm, EmployeeLoginSection } from "@/features/employees/components/employee-form"
import { getOfficeEmployee, suggestedUsernameFor } from "@/features/employees/employees.queries"
import { rolesFor } from "@/lib/dal/permissions"
import { requireRole } from "@/lib/dal/user"

export const metadata: Metadata = { title: "Edit employee" }

async function EditContent({ params }: PageProps<"/admin/employees/[id]/edit">) {
  await requireRole(rolesFor("employees.office.manage"))
  const id = z.uuid().safeParse((await params).id)
  if (!id.success) notFound()
  const employee = await getOfficeEmployee(id.data)
  if (!employee) notFound()
  return (
    <>
      <PageBreadcrumb items={[{ label: "Employees", href: "/admin/employees" }, { label: `${employee.firstName} ${employee.lastName}`, href: `/admin/employees/${employee.id}` }, { label: "Edit" }]} />
      <PageHeader title={`${employee.firstName} ${employee.lastName}`} description="Edit the employee's details." />
      <div className="max-w-2xl space-y-6">
        <EditEmployeeForm employee={employee} cancelHref={`/admin/employees/${employee.id}`} />
        <EmployeeLoginSection employee={{ ...employee, suggestedUsername: employee.username ? "" : await suggestedUsernameFor(employee.firstName, employee.employeeNo) }} />
      </div>
    </>
  )
}

export default function EditEmployeePage(props: PageProps<"/admin/employees/[id]/edit">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <EditContent {...props} />
    </Suspense>
  )
}
