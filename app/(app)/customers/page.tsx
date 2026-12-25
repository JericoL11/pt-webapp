import type { Metadata } from "next"
import Link from "next/link"
import { Suspense } from "react"
import { Plus } from "lucide-react"
import { PageHeader } from "@/components/layout/page-header"
import { PageSkeleton } from "@/components/layout/page-skeleton"
import { UrlDialog } from "@/components/layout/url-dialog"
import { Button } from "@/components/ui/button"
import { CustomersTable } from "@/features/customers/components/customers-table"
import { listCustomers } from "@/features/customers/customers.queries"
import { can, rolesFor } from "@/lib/dal/permissions"
import { CustomerForm } from "@/features/customers/components/customer-form"
import { requireRole } from "@/lib/dal/user"
import { firstParam } from "@/lib/search-params"

export const metadata: Metadata = { title: "Customers" }

async function CustomersContent({ searchParams }: PageProps<"/customers">) {
  const user = await requireRole(rolesFor("customers.view"))
  const result = await listCustomers()

  // The create window lives in the URL (?new=1).
  const adding = result.canEdit && firstParam((await searchParams).new) === "1"

  return (
    <>
      <PageHeader
        title="Customers"
        description="The companies and people you service, with their trucks and equipment."
        actions={
          result.canEdit ? (
            <Button asChild>
              <Link href="/customers?new=1" scroll={false}><Plus /> Add customer</Link>
            </Button>
          ) : null
        }
      />
      <CustomersTable rows={result.rows} />
      <UrlDialog open={adding} closeHref="/customers" title="Add customer" description="You can add their vehicles on the next page.">
        {adding ? <CustomerForm canSetVip={can(user.role, "customers.vip")} cancelHref="/customers" /> : null}
      </UrlDialog>
    </>
  )
}

export default function CustomersPage(props: PageProps<"/customers">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <CustomersContent {...props} />
    </Suspense>
  )
}
