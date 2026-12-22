import type { Metadata } from "next"
import { notFound } from "next/navigation"
import { Suspense } from "react"
import { z } from "zod"
import { PageBreadcrumb } from "@/components/layout/page-breadcrumb"
import { PageHeader } from "@/components/layout/page-header"
import { PageSkeleton } from "@/components/layout/page-skeleton"
import { RecordTabs } from "@/components/layout/record-tabs"
import { RecordHistory } from "@/features/audit/record-history"
import { EmployeeLoginSection } from "@/features/employees/components/employee-form"
import { DeleteMechanicButton } from "@/features/mechanics/components/delete-mechanic-button"
import { MechanicForm } from "@/features/mechanics/components/mechanic-form"
import { suggestedUsernameFor } from "@/features/employees/employees.queries"
import { getMechanic } from "@/features/mechanics/mechanics.queries"
import { can, rolesFor } from "@/lib/dal/permissions"
import { requireRole } from "@/lib/dal/user"
import { oneOf } from "@/lib/search-params"

export const metadata: Metadata = { title: "Edit mechanic" }

async function EditMechanicContent({ params, searchParams }: PageProps<"/mechanics/[id]/edit">) {
  const user = await requireRole(rolesFor("mechanics.manage"))
  const id = z.uuid().safeParse((await params).id)
  if (!id.success) notFound()
  const mechanic = await getMechanic(id.data)
  if (!mechanic) notFound()

  const tab = oneOf((await searchParams).tab, ["history"] as const)
  const base = `/mechanics/${mechanic.id}/edit`
  const name = `${mechanic.firstName} ${mechanic.lastName}`

  return (
    <>
      <PageBreadcrumb items={[{ label: "Mechanics", href: "/mechanics" }, { label: name }]} />
      <PageHeader
        title={name}
        description={`${mechanic.employeeNo}. Edit the details or see every change made to this record.`}
        actions={<DeleteMechanicButton id={mechanic.id} name={name} />}
      />
      <RecordTabs
        tabs={[
          { label: "Details", href: base, active: tab !== "history" },
          { label: "History", href: `${base}?tab=history`, active: tab === "history" },
        ]}
      />
      {tab === "history" ? (
        <Suspense fallback={<PageSkeleton />}>
          <RecordHistory tableName="employees" recordId={mechanic.id} />
        </Suspense>
      ) : (
        <div className="max-w-2xl space-y-6">
          <MechanicForm mechanic={mechanic} />
          {can(user.role, "employees.office.manage") ? <EmployeeLoginSection employee={{ ...mechanic, suggestedUsername: mechanic.username ? "" : await suggestedUsernameFor(mechanic.firstName, mechanic.employeeNo) }} roles={["mechanic"]} /> : null}
        </div>
      )}
    </>
  )
}

export default function EditMechanicPage(props: PageProps<"/mechanics/[id]/edit">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <EditMechanicContent {...props} />
    </Suspense>
  )
}
