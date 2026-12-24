import type { Metadata } from "next"
import Link from "next/link"
import { Suspense } from "react"
import { Plus } from "lucide-react"
import { PageHeader } from "@/components/layout/page-header"
import { PageSkeleton } from "@/components/layout/page-skeleton"
import { Button } from "@/components/ui/button"
import { CustomersTable } from "@/features/customers/components/customers-table"
import { listCustomers } from "@/features/customers/customers.queries"
import { rolesFor } from "@/lib/dal/permissions"
import { requireRole } from "@/lib/dal/user"

export const metadata: Metadata = { title: "Customers" }

async function CustomersContent() {
  await requireRole(rolesFor("customers.view"))
  const result = await listCustomers()

  return (
    <>
      <PageHeader
        title="Customers"
        description="The companies and people you service, with their trucks and equipment."
        actions={
          result.canEdit ? (
            <Button asChild>
              <Link href="/customers/new"><Plus /> Add customer</Link>
            </Button>
          ) : null
        }
      />
      <CustomersTable rows={result.rows} />
    </>
  )
}

export default function CustomersPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <CustomersContent />
    </Suspense>
  )
}
