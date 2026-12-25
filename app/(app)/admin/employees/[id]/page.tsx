import type { Metadata } from "next"
import Link from "next/link"
import { notFound } from "next/navigation"
import { Suspense } from "react"
import { Pencil, UserRound } from "lucide-react"
import { z } from "zod"
import { CreatedAt } from "@/components/layout/created-at"
import { Detail } from "@/components/layout/detail"
import { PageBreadcrumb } from "@/components/layout/page-breadcrumb"
import { PageHeader } from "@/components/layout/page-header"
import { PageSkeleton } from "@/components/layout/page-skeleton"
import { RecordTabs } from "@/components/layout/record-tabs"
import { SectionCard } from "@/components/layout/section-card"
import { StatusBadge } from "@/components/layout/status-badge"
import { Button } from "@/components/ui/button"
import { RecordHistory } from "@/features/audit/record-history"
import { getOfficeEmployee } from "@/features/employees/employees.queries"
import { rolesFor } from "@/lib/dal/permissions"
import { requireRole } from "@/lib/dal/user"
import { oneOf } from "@/lib/search-params"

export const metadata: Metadata = { title: "Employee" }

async function EmployeeContent({ params, searchParams }: PageProps<"/admin/employees/[id]">) {
  await requireRole(rolesFor("employees.office.manage"))
  const id = z.uuid().safeParse((await params).id)
  if (!id.success) notFound()
  const employee = await getOfficeEmployee(id.data)
  if (!employee) notFound()

  const tab = oneOf((await searchParams).tab, ["history"] as const)
  const base = `/admin/employees/${employee.id}`
  const name = `${employee.firstName} ${employee.lastName}`

  return (
    <>
      <PageBreadcrumb items={[{ label: "Employees", href: "/admin/employees" }, { label: name }]} />
      <PageHeader
        title={name}
        description={employee.employeeNo}
        actions={<Button asChild variant="outline"><Link href={`${base}/edit`}><Pencil /> Edit</Link></Button>}
      />
      <div className="flex flex-wrap items-center gap-2">
        <StatusBadge status={employee.isActive ? "active" : "inactive"} />
      </div>
      <RecordTabs
        tabs={[
          { label: "Details", href: base, active: tab !== "history" },
          { label: "History", href: `${base}?tab=history`, active: tab === "history" },
        ]}
      />
      {tab === "history" ? (
        <Suspense fallback={<PageSkeleton />}>
          <RecordHistory tableName="employees" recordId={employee.id} />
        </Suspense>
      ) : (
        <SectionCard title="Employee" icon={UserRound}>
          <dl className="grid gap-4 sm:grid-cols-2">
            <Detail label="Job title">{employee.jobTitle}</Detail>
            <Detail label="Type">{employee.accountType === "system" ? "System account" : "Employee"}</Detail>
            <Detail label="Phone">{employee.phone}</Detail>
            <Detail label="Email">{employee.email}</Detail>
            <Detail label="Created"><CreatedAt value={employee.createdAt} /></Detail>
            <Detail label="Login">{employee.username ?? "No login"}</Detail>
          </dl>
        </SectionCard>
      )}
    </>
  )
}

export default function EmployeePage(props: PageProps<"/admin/employees/[id]">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <EmployeeContent {...props} />
    </Suspense>
  )
}
