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
import { VehicleTypeForm } from "@/features/vehicle-types/components/type-form"
import { Button } from "@/components/ui/button"
import { RecordHistory } from "@/features/audit/record-history"
import { TypeVehiclesTable } from "@/features/vehicle-types/components/type-vehicles-table"
import { deleteVehicleType } from "@/features/vehicle-types/vehicle-types.actions"
import { getVehicleType, listTypeVehicles } from "@/features/vehicle-types/vehicle-types.queries"
import { rolesFor } from "@/lib/dal/permissions"
import { requireRole } from "@/lib/dal/user"
import { firstParam, oneOf } from "@/lib/search-params"

export const metadata: Metadata = { title: "Vehicle type" }

async function VehicleTypeContent({ params, searchParams }: PageProps<"/vehicles/types/[id]">) {
  await requireRole(rolesFor("vehicleTypes.manage"))
  const id = z.uuid().safeParse((await params).id)
  if (!id.success) notFound()
  const vehicleType = await getVehicleType(id.data)
  if (!vehicleType) notFound()

  const sp = await searchParams
  const tab = oneOf(sp.tab, ["history"] as const)
  const base = `/vehicles/types/${vehicleType.id}`
  const vehicles = await listTypeVehicles(vehicleType.id)

  // The edit window lives in the URL (?edit=1).
  const editOpen = tab !== "history" && firstParam(sp.edit) === "1"

  return (
    <>
      <PageBreadcrumb items={[{ label: "Vehicle types", href: "/vehicles/types" }, { label: vehicleType.name }]} />
      <PageHeader
        title={vehicleType.name}
        description={<>Created {formatDate(manilaDay(vehicleType.createdAt))} <span className="text-xs">{formatTime(vehicleType.createdAt)}</span></>}
        actions={
          <>
            <Button asChild variant="outline"><Link href={`${base}?edit=1`} scroll={false}><Pencil /> Edit</Link></Button>
            {vehicles.length === 0 ? <DeleteRecordButton name={vehicleType.name} action={deleteVehicleType.bind(null, vehicleType.id)} description="No vehicle has this type. It leaves the list and can no longer be chosen; its History is kept." /> : null}
          </>
        }
      />
      <div className="flex flex-wrap items-center gap-2">
        <StatusBadge status={vehicleType.isActive ? "active" : "inactive"} />
      </div>
      <RecordTabs
        tabs={[
          { label: "Details", href: base, active: tab !== "history" },
          { label: "History", href: `${base}?tab=history`, active: tab === "history" },
        ]}
      />
      {tab === "history" ? (
        <Suspense fallback={<PageSkeleton />}>
          <RecordHistory tableName="vehicle_types" recordId={vehicleType.id} />
        </Suspense>
      ) : (
        <SectionCard title={`Vehicles (${vehicles.length})`} icon={Truck}>
          <TypeVehiclesTable rows={vehicles} />
        </SectionCard>
      )}
      <UrlDialog open={editOpen} closeHref={base} title="Edit vehicle type" description="Rename the type or switch it off. Your changes are recorded in the History.">
        {editOpen ? <VehicleTypeForm vehicleType={vehicleType} cancelHref={base} /> : null}
      </UrlDialog>
    </>
  )
}

export default function VehicleTypePage(props: PageProps<"/vehicles/types/[id]">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <VehicleTypeContent {...props} />
    </Suspense>
  )
}
