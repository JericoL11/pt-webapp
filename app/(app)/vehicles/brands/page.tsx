import type { Metadata } from "next"
import Link from "next/link"
import { Suspense } from "react"
import { Plus } from "lucide-react"
import { PageHeader } from "@/components/layout/page-header"
import { PageSkeleton } from "@/components/layout/page-skeleton"
import { Button } from "@/components/ui/button"
import { BrandsTable } from "@/features/vehicle-brands/components/brands-table"
import { listBrands } from "@/features/vehicle-brands/vehicle-brands.queries"
import { rolesFor } from "@/lib/dal/permissions"
import { requireRole } from "@/lib/dal/user"

export const metadata: Metadata = { title: "Brands" }

async function BrandsContent() {
  await requireRole(rolesFor("vehicleBrands.manage"))
  const result = await listBrands()

  return (
    <>
      <PageHeader
        title="Brands"
        description="The truck and equipment brands you can choose for a vehicle."
        actions={
          result.canManage ? (
            <Button asChild>
              <Link href="/vehicles/brands/new"><Plus /> Add brand</Link>
            </Button>
          ) : null
        }
      />
      <BrandsTable rows={result.rows} canManage={result.canManage} />
    </>
  )
}

export default function BrandsPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <BrandsContent />
    </Suspense>
  )
}
