import type { Metadata } from "next"
import { Suspense } from "react"
import { PageBreadcrumb } from "@/components/layout/page-breadcrumb"
import { PageHeader } from "@/components/layout/page-header"
import { PageSkeleton } from "@/components/layout/page-skeleton"
import { RepairOrderForm } from "@/features/repair-orders/components/repair-order-form"
import { getFormOptions } from "@/features/repair-orders/repair-orders.queries"
import { todayInManila } from "@/lib/dates"
import { can, rolesFor } from "@/lib/dal/permissions"
import { requireRole } from "@/lib/dal/user"
import { firstParam } from "@/lib/search-params"

export const metadata: Metadata = { title: "Add repair order" }

async function NewRepairOrderContent({ searchParams }: PageProps<"/repair-orders/new">) {
  const user = await requireRole(rolesFor("repairOrders.edit"))
  const [options, defaultDate, sp] = await Promise.all([getFormOptions(), todayInManila(), searchParams])
  const customer = firstParam(sp.customer)

  return (
    <>
      <PageBreadcrumb items={[{ label: "Repair orders", href: "/repair-orders" }, { label: "Add repair order" }]} />
      <PageHeader title="Add repair order" description="Type the RO number from the paper repair order. The transaction number (the year and a count, like 2026-0001) is given when you save." />
      <RepairOrderForm
        options={options}
        canSeeCosts={can(user.role, "repairOrders.costs")}
        showAvailability={can(user.role, "scheduler.assign")}
        defaultDate={defaultDate}
        defaultCustomerId={options.customers.some((c) => c.id === customer) ? customer : undefined}
        cancelHref="/repair-orders"
      />
    </>
  )
}

export default function NewRepairOrderPage(props: PageProps<"/repair-orders/new">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <NewRepairOrderContent {...props} />
    </Suspense>
  )
}
