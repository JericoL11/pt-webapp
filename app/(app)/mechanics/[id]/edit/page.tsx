import type { Metadata } from "next"
import { notFound } from "next/navigation"
import { Suspense } from "react"
import { z } from "zod"
import { PageBreadcrumb } from "@/components/layout/page-breadcrumb"
import { PageHeader } from "@/components/layout/page-header"
import { PageSkeleton } from "@/components/layout/page-skeleton"
import { EmployeeLoginSection } from "@/features/employees/components/employee-form"
import { MechanicForm } from "@/features/mechanics/components/mechanic-form"
import { suggestedUsernameFor } from "@/features/employees/employees.queries"
import { getMechanic } from "@/features/mechanics/mechanics.queries"
import { can, rolesFor } from "@/lib/dal/permissions"
import { requireRole } from "@/lib/dal/user"

export const metadata: Metadata = { title: "Edit mechanic" }

async function EditMechanicContent({ params }: PageProps<"/mechanics/[id]/edit">) {
  const user = await requireRole(rolesFor("mechanics.manage"))
  const id = z.uuid().safeParse((await params).id)
  if (!id.success) notFound()
  const mechanic = await getMechanic(id.data)
  if (!mechanic) notFound()

  const name = `${mechanic.firstName} ${mechanic.lastName}`
  const details = `/mechanics/${mechanic.id}`

  return (
    <>
      <PageBreadcrumb items={[{ label: "Mechanics", href: "/mechanics" }, { label: name, href: details }, { label: "Edit" }]} />
      <PageHeader title={`Edit ${name}`} description={mechanic.employeeNo} />
      <div className="max-w-2xl space-y-6">
        <MechanicForm mechanic={mechanic} cancelHref={details} />
        {can(user.role, "employees.office.manage") ? <EmployeeLoginSection employee={{ ...mechanic, suggestedUsername: mechanic.username ? "" : await suggestedUsernameFor(mechanic.firstName, mechanic.employeeNo) }} roles={["mechanic"]} /> : null}
      </div>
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
