import type { Metadata } from "next"
import { Suspense } from "react"
import { PageBreadcrumb } from "@/components/layout/page-breadcrumb"
import { PageHeader } from "@/components/layout/page-header"
import { PageSkeleton } from "@/components/layout/page-skeleton"
import { MechanicForm } from "@/features/mechanics/components/mechanic-form"
import { rolesFor } from "@/lib/dal/permissions"
import { requireRole } from "@/lib/dal/user"

export const metadata: Metadata = { title: "Add mechanic" }

async function NewMechanicContent() {
  await requireRole(rolesFor("mechanics.manage"))
  return (
    <>
      <PageBreadcrumb items={[{ label: "Mechanics", href: "/mechanics" }, { label: "Add mechanic" }]} />
      <PageHeader title="Add mechanic" description="Add a mechanic or helper. They get the next MEC number automatically." />
      <MechanicForm />
    </>
  )
}

export default function NewMechanicPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <NewMechanicContent />
    </Suspense>
  )
}
