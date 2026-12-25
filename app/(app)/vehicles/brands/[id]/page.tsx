import type { Metadata } from "next"
import Link from "next/link"
import { notFound } from "next/navigation"
import { Suspense } from "react"
import { Pencil, Truck } from "lucide-react"
import { z } from "zod"
import { formatDate, formatTime, manilaDay } from "@/lib/format"
import { PageBreadcrumb } from "@/components/layout/page-breadcrumb"
import { PageHeader } from "@/components/layout/page-header"
import { PageSkeleton } from "@/components/layout/page-skeleton"
import { RecordTabs } from "@/components/layout/record-tabs"
import { SectionCard } from "@/components/layout/section-card"
import { StatusBadge } from "@/components/layout/status-badge"
import { Button } from "@/components/ui/button"
import { RecordHistory } from "@/features/audit/record-history"
import { BrandVehiclesTable } from "@/features/vehicle-brands/components/brand-vehicles-table"
import { getBrand, listBrandVehicles } from "@/features/vehicle-brands/vehicle-brands.queries"
import { rolesFor } from "@/lib/dal/permissions"
import { requireRole } from "@/lib/dal/user"
import { oneOf } from "@/lib/search-params"

export const metadata: Metadata = { title: "Brand" }

async function BrandContent({ params, searchParams }: PageProps<"/vehicles/brands/[id]">) {
  await requireRole(rolesFor("vehicleBrands.manage"))
  const id = z.uuid().safeParse((await params).id)
  if (!id.success) notFound()
  const brand = await getBrand(id.data)
  if (!brand) notFound()

  const tab = oneOf((await searchParams).tab, ["history"] as const)
  const base = `/vehicles/brands/${brand.id}`
  const vehicles = tab === "history" ? [] : await listBrandVehicles(brand.id)

  return (
    <>
      <PageBreadcrumb items={[{ label: "Brands", href: "/vehicles/brands" }, { label: brand.name }]} />
      <PageHeader
        title={brand.name}
        description={<>Created {formatDate(manilaDay(brand.createdAt))} <span className="text-xs">{formatTime(brand.createdAt)}</span></>}
        actions={<Button asChild variant="outline"><Link href={`${base}/edit`}><Pencil /> Edit</Link></Button>}
      />
      <div className="flex flex-wrap items-center gap-2">
        <StatusBadge status={brand.isActive ? "active" : "inactive"} />
      </div>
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
        <SectionCard title={`Vehicles (${vehicles.length})`} icon={Truck}>
          <BrandVehiclesTable rows={vehicles} />
        </SectionCard>
      )}
    </>
  )
}

export default function BrandPage(props: PageProps<"/vehicles/brands/[id]">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <BrandContent {...props} />
    </Suspense>
  )
}
