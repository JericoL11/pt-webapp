import type { Metadata } from "next"
import { notFound } from "next/navigation"
import { Suspense } from "react"
import { z } from "zod"
import { PageBreadcrumb } from "@/components/layout/page-breadcrumb"
import { PageHeader } from "@/components/layout/page-header"
import { PageSkeleton } from "@/components/layout/page-skeleton"
import { BrandForm } from "@/features/vehicle-brands/components/brand-form"
import { getBrand } from "@/features/vehicle-brands/vehicle-brands.queries"
import { rolesFor } from "@/lib/dal/permissions"
import { requireRole } from "@/lib/dal/user"

export const metadata: Metadata = { title: "Edit brand" }

async function EditBrandContent({ params }: PageProps<"/vehicles/brands/[id]/edit">) {
  await requireRole(rolesFor("vehicleBrands.manage"))
  const id = z.uuid().safeParse((await params).id)
  if (!id.success) notFound()
  const brand = await getBrand(id.data)
  if (!brand) notFound()

  const details = `/vehicles/brands/${brand.id}`

  return (
    <>
      <PageBreadcrumb items={[{ label: "Brands", href: "/vehicles/brands" }, { label: brand.name, href: details }, { label: "Edit" }]} />
      <PageHeader title={`Edit ${brand.name}`} />
      <BrandForm brand={brand} cancelHref={details} />
    </>
  )
}

export default function EditBrandPage(props: PageProps<"/vehicles/brands/[id]/edit">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <EditBrandContent {...props} />
    </Suspense>
  )
}
