import type { Metadata } from "next"
import { notFound, redirect } from "next/navigation"
import { Suspense } from "react"
import { z } from "zod"
import { PageBreadcrumb } from "@/components/layout/page-breadcrumb"
import { PageHeader } from "@/components/layout/page-header"
import { PageSkeleton } from "@/components/layout/page-skeleton"
import { RepairOrderForm } from "@/features/repair-orders/components/repair-order-form"
import { getFormOptions, getRepairOrder } from "@/features/repair-orders/repair-orders.queries"
import { can, rolesFor } from "@/lib/dal/permissions"
import { requireRole } from "@/lib/dal/user"

export const metadata: Metadata = { title: "Edit repair order" }

async function EditRepairOrderContent({ params }: PageProps<"/repair-orders/[id]/edit">) {
  const user = await requireRole(rolesFor("repairOrders.edit"))
  const id = z.uuid().safeParse((await params).id)
  if (!id.success) notFound()
  const [order, options] = await Promise.all([getRepairOrder(id.data), getFormOptions()])
  if (!order) notFound()
  // Only a pending order can be edited; a completed or cancelled one is opened read-only on its details page.
  if (order.status !== "pending") redirect(`/repair-orders/${order.id}`)

  return (
    <>
      <PageBreadcrumb items={[{ label: "Repair orders", href: "/repair-orders" }, { label: order.roNo, href: `/repair-orders/${order.id}` }, { label: "Edit" }]} />
      <PageHeader title={`Edit ${order.roNo}`} description={`Transaction ${order.transactionNo}. Change the job or its charges. Your changes are recorded in the History.`} />
      <RepairOrderForm
        order={order}
        options={options}
        canSeeCosts={can(user.role, "repairOrders.costs")}
        showAvailability={can(user.role, "scheduler.assign")}
        defaultDate={order.roDate}
        cancelHref={`/repair-orders/${order.id}`}
      />
    </>
  )
}

export default function EditRepairOrderPage(props: PageProps<"/repair-orders/[id]/edit">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <EditRepairOrderContent {...props} />
    </Suspense>
  )
}
