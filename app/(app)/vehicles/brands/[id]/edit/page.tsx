import type { Metadata } from "next"
import { notFound } from "next/navigation"
import { Suspense } from "react"
import { z } from "zod"
import { PageBreadcrumb } from "@/components/layout/page-breadcrumb"
import { PageHeader } from "@/components/layout/page-header"
import { PageSkeleton } from "@/components/layout/page-skeleton"
import { RecordTabs } from "@/components/layout/record-tabs"
import { RecordHistory } from "@/features/audit/record-history"
import { BrandForm } from "@/features/vehicle-brands/components/brand-form"
import { getBrand } from "@/features/vehicle-brands/vehicle-brands.queries"
import { rolesFor } from "@/lib/dal/permissions"
import { requireRole } from "@/lib/dal/user"
import { oneOf } from "@/lib/search-params"

export const metadata: Metadata = { title: "Edit brand" }

async function EditBrandContent({ params, searchParams }: PageProps<"/vehicles/brands/[id]/edit">) {
  await requireRole(rolesFor("vehicleBrands.manage"))
  const id = z.uuid().safeParse((await params).id)
  if (!id.success) notFound()
  const brand = await getBrand(id.data)
  if (!brand) notFound()

  const tab = oneOf((await searchParams).tab, ["history"] as const)
  const base = `/vehicles/brands/${brand.id}/edit`

  return (
    <>
      <PageBreadcrumb items={[{ label: "Brands", href: "/vehicles/brands" }, { label: brand.name }]} />
      <PageHeader title={brand.name} description="Edit the brand or see every change made to it." />
      <RecordTabs
        tabs={[
          { label: "Details", href: base, active: tab !== "history" },
          { label: "History", href: `${base}?tab=history`, active: tab === "history" },
        ]}
      />
      {tab === "history" ? (
        <Suspense fallback={<PageSkeleton />}>
          <RecordHistory tableName="vehicle_brands" recordId={brand.id} />
        </Suspense>
      ) : (
        <BrandForm brand={brand} />
      )}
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
