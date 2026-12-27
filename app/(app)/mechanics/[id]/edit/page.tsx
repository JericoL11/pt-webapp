import type { Metadata } from "next"
import { notFound } from "next/navigation"
import { Suspense } from "react"
import { z } from "zod"
import { PageBreadcrumb } from "@/components/layout/page-breadcrumb"
import { PageHeader } from "@/components/layout/page-header"
import { PageSkeleton } from "@/components/layout/page-skeleton"
import { MechanicForm } from "@/features/mechanics/components/mechanic-form"
import { getMechanic } from "@/features/mechanics/mechanics.queries"
import { rolesFor } from "@/lib/dal/permissions"
import { requireRole } from "@/lib/dal/user"

export const metadata: Metadata = { title: "Edit mechanic" }

async function EditMechanicContent({ params }: PageProps<"/mechanics/[id]/edit">) {
  await requireRole(rolesFor("mechanics.manage"))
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
      <MechanicForm mechanic={mechanic} cancelHref={details} />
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
