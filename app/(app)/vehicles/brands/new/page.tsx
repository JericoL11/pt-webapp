import type { Metadata } from "next"
import { Suspense } from "react"
import { PageBreadcrumb } from "@/components/layout/page-breadcrumb"
import { PageHeader } from "@/components/layout/page-header"
import { PageSkeleton } from "@/components/layout/page-skeleton"
import { BrandForm } from "@/features/vehicle-brands/components/brand-form"
import { rolesFor } from "@/lib/dal/permissions"
import { requireRole } from "@/lib/dal/user"

export const metadata: Metadata = { title: "Add brand" }

async function NewBrandContent() {
  await requireRole(rolesFor("vehicleBrands.manage"))
  return (
    <>
      <PageBreadcrumb items={[{ label: "Brands", href: "/vehicles/brands" }, { label: "Add brand" }]} />
      <PageHeader title="Add brand" description="Add a truck or equipment brand to the list." />
      <BrandForm />
    </>
  )
}

export default function NewBrandPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <NewBrandContent />
    </Suspense>
  )
}
