import type { Metadata } from "next"
import Link from "next/link"
import { notFound } from "next/navigation"
import { Suspense } from "react"
import { Pencil, Truck } from "lucide-react"
import { z } from "zod"
import { formatDate, formatTime, manilaDay } from "@/lib/format"
import { DeleteRecordButton } from "@/components/layout/delete-record-button"
import { PageBreadcrumb } from "@/components/layout/page-breadcrumb"
import { PageHeader } from "@/components/layout/page-header"
import { PageSkeleton } from "@/components/layout/page-skeleton"
import { RecordTabs } from "@/components/layout/record-tabs"
import { SectionCard } from "@/components/layout/section-card"
import { StatusBadge } from "@/components/layout/status-badge"
import { UrlDialog } from "@/components/layout/url-dialog"
import { BrandForm } from "@/features/vehicle-brands/components/brand-form"
import { Button } from "@/components/ui/button"
import { RecordHistory } from "@/features/audit/record-history"
import { BrandVehiclesTable } from "@/features/vehicle-brands/components/brand-vehicles-table"
import { deleteBrand } from "@/features/vehicle-brands/vehicle-brands.actions"
import { getBrand, listBrandVehicles } from "@/features/vehicle-brands/vehicle-brands.queries"
import { rolesFor } from "@/lib/dal/permissions"
import { requireRole } from "@/lib/dal/user"
import { firstParam, oneOf } from "@/lib/search-params"

export const metadata: Metadata = { title: "Brand" }

async function BrandContent({ params, searchParams }: PageProps<"/vehicles/brands/[id]">) {
  await requireRole(rolesFor("vehicleBrands.manage"))
  const id = z.uuid().safeParse((await params).id)
  if (!id.success) notFound()
  const brand = await getBrand(id.data)
  if (!brand) notFound()

  const sp = await searchParams
  const tab = oneOf(sp.tab, ["history"] as const)
  const base = `/vehicles/brands/${brand.id}`
  const vehicles = await listBrandVehicles(brand.id)

  // The edit window lives in the URL (?edit=1).
  const editOpen = tab !== "history" && firstParam(sp.edit) === "1"

  return (
    <>
      <PageBreadcrumb items={[{ label: "Brands", href: "/vehicles/brands" }, { label: brand.name }]} />
      <PageHeader
        title={brand.name}
        description={<>Created {formatDate(manilaDay(brand.createdAt))} <span className="text-xs">{formatTime(brand.createdAt)}</span></>}
        actions={
          <>
            <Button asChild variant="outline"><Link href={`${base}?edit=1`} scroll={false}><Pencil /> Edit</Link></Button>
            {vehicles.length === 0 ? <DeleteRecordButton name={brand.name} action={deleteBrand.bind(null, brand.id)} description="No vehicle has this brand. It leaves the list and can no longer be chosen; its History is kept." /> : null}
          </>
        }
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
      <UrlDialog open={editOpen} closeHref={base} title="Edit brand" description="Rename the brand or switch it off. Your changes are recorded in the History.">
        {editOpen ? <BrandForm brand={brand} cancelHref={base} /> : null}
      </UrlDialog>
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
