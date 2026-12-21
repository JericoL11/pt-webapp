import type { Metadata } from "next"
import { Suspense } from "react"
import { PageBreadcrumb } from "@/components/layout/page-breadcrumb"
import { PageHeader } from "@/components/layout/page-header"
import { PageSkeleton } from "@/components/layout/page-skeleton"
import { CustomerForm } from "@/features/customers/components/customer-form"
import { can, rolesFor } from "@/lib/dal/permissions"
import { requireRole } from "@/lib/dal/user"

export const metadata: Metadata = { title: "Add customer" }

async function NewCustomerContent() {
  const user = await requireRole(rolesFor("customers.edit"))
  return (
    <>
      <PageBreadcrumb items={[{ label: "Customers", href: "/customers" }, { label: "Add customer" }]} />
      <PageHeader title="Add customer" description="You can add their vehicles on the next page." />
      <CustomerForm canSetVip={can(user.role, "customers.vip")} cancelHref="/customers" />
    </>
  )
}

export default function NewCustomerPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <NewCustomerContent />
    </Suspense>
  )
}
