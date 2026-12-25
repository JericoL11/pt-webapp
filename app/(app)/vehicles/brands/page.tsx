import type { Metadata } from "next"
import Link from "next/link"
import { Suspense } from "react"
import { Plus } from "lucide-react"
import { PageHeader } from "@/components/layout/page-header"
import { PageSkeleton } from "@/components/layout/page-skeleton"
import { UrlDialog } from "@/components/layout/url-dialog"
import { Button } from "@/components/ui/button"
import { BrandsTable } from "@/features/vehicle-brands/components/brands-table"
import { listBrands } from "@/features/vehicle-brands/vehicle-brands.queries"
import { rolesFor } from "@/lib/dal/permissions"
import { BrandForm } from "@/features/vehicle-brands/components/brand-form"
import { requireRole } from "@/lib/dal/user"
import { firstParam } from "@/lib/search-params"

export const metadata: Metadata = { title: "Brands" }

async function BrandsContent({ searchParams }: PageProps<"/vehicles/brands">) {
  await requireRole(rolesFor("vehicleBrands.manage"))
  const result = await listBrands()

  // The create window lives in the URL (?new=1).
  const adding = result.canManage && firstParam((await searchParams).new) === "1"

  return (
    <>
      <PageHeader
        title="Brands"
        description="The truck and equipment brands you can choose for a vehicle."
        actions={
          result.canManage ? (
            <Button asChild>
              <Link href="/vehicles/brands?new=1" scroll={false}><Plus /> Add brand</Link>
            </Button>
          ) : null
        }
      />
      <BrandsTable rows={result.rows} canManage={result.canManage} />
      <UrlDialog open={adding} closeHref="/vehicles/brands" title="Add brand" description="Add a truck or equipment brand to the list.">
        {adding ? <BrandForm cancelHref="/vehicles/brands" /> : null}
      </UrlDialog>
    </>
  )
}

export default function BrandsPage(props: PageProps<"/vehicles/brands">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <BrandsContent {...props} />
    </Suspense>
  )
}
