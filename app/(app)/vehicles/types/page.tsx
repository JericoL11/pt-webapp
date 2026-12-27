import type { Metadata } from "next"
import Link from "next/link"
import { Suspense } from "react"
import { Plus } from "lucide-react"
import { PageHeader } from "@/components/layout/page-header"
import { PageSkeleton } from "@/components/layout/page-skeleton"
import { UrlDialog } from "@/components/layout/url-dialog"
import { Button } from "@/components/ui/button"
import { VehicleTypesTable } from "@/features/vehicle-types/components/types-table"
import { listVehicleTypes } from "@/features/vehicle-types/vehicle-types.queries"
import { rolesFor } from "@/lib/dal/permissions"
import { VehicleTypeForm } from "@/features/vehicle-types/components/type-form"
import { requireRole } from "@/lib/dal/user"
import { firstParam } from "@/lib/search-params"

export const metadata: Metadata = { title: "Vehicle types" }

async function VehicleTypesContent({ searchParams }: PageProps<"/vehicles/types">) {
  await requireRole(rolesFor("vehicleTypes.manage"))
  const result = await listVehicleTypes()

  // The create window lives in the URL (?new=1).
  const adding = result.canManage && firstParam((await searchParams).new) === "1"

  return (
    <>
      <PageHeader
        title="Vehicle types"
        description="The kinds of truck and equipment you can choose for a vehicle."
        actions={
          result.canManage ? (
            <Button asChild>
              <Link href="/vehicles/types?new=1" scroll={false}><Plus /> Add vehicle type</Link>
            </Button>
          ) : null
        }
      />
      <VehicleTypesTable rows={result.rows} canManage={result.canManage} />
      <UrlDialog open={adding} closeHref="/vehicles/types" title="Add vehicle type" description="Add a kind of truck or equipment to the list.">
        {adding ? <VehicleTypeForm cancelHref="/vehicles/types" /> : null}
      </UrlDialog>
    </>
  )
}

export default function VehicleTypesPage(props: PageProps<"/vehicles/types">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <VehicleTypesContent {...props} />
    </Suspense>
  )
}
