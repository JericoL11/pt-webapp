import type { Metadata } from "next"
import Link from "next/link"
import { Suspense } from "react"
import { z } from "zod"
import { Plus } from "lucide-react"
import { PageHeader } from "@/components/layout/page-header"
import { PageSkeleton } from "@/components/layout/page-skeleton"
import { UrlDialog } from "@/components/layout/url-dialog"
import { Button } from "@/components/ui/button"
import { OrderReport, OrderReportSkeleton } from "@/features/scheduler/components/order-report"
import { RepairOrdersTable } from "@/features/repair-orders/components/repair-orders-table"
import { pageRepairOrders, repairOrderListParams } from "@/features/repair-orders/repair-orders.queries"
import { can, rolesFor } from "@/lib/dal/permissions"
import { requireRole } from "@/lib/dal/user"
import { firstParam, listParamsHref } from "@/lib/search-params"

export const metadata: Metadata = { title: "Repair orders" }

async function RepairOrdersContent({ searchParams }: PageProps<"/repair-orders">) {
  const user = await requireRole(rolesFor("repairOrders.view"))
  const sp = await searchParams
  const result = await pageRepairOrders(repairOrderListParams(sp))

  // The mechanics' report window (?report=<order id>) is back office only: Staff cannot see other people's tasks.
  const canReport = can(user.role, "scheduler.assign")
  const parsedReport = z.uuid().safeParse(firstParam(sp.report))
  const reportId = canReport && parsedReport.success ? parsedReport.data : undefined
  const reportOrder = reportId ? result.rows.find((r) => r.id === reportId) : undefined

  return (
    <>
      <PageHeader
        title="Repair orders"
        description="Jobs for your customers' trucks and equipment, from quotation to payment."
        actions={
          result.canAdd ? (
            <Button asChild>
              <Link href="/repair-orders/new"><Plus /> Add repair order</Link>
            </Button>
          ) : null
        }
      />
      <RepairOrdersTable rows={result.rows} showReport={canReport} paging={result.paging} />
      {canReport ? (
        <UrlDialog
          open={Boolean(reportId)} closeHref={listParamsHref("/repair-orders", result.paging)} title="Mechanics' report"
          description={reportOrder ? `What each mechanic wrote when they completed their task. ${reportOrder.roNo} · ${reportOrder.customerName}` : "What each mechanic wrote when they completed their task."}
        >
          {reportId ? (
            <Suspense fallback={<OrderReportSkeleton />}>
              <OrderReport repairOrderId={reportId} />
            </Suspense>
          ) : null}
        </UrlDialog>
      ) : null}
    </>
  )
}

export default function RepairOrdersPage(props: PageProps<"/repair-orders">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <RepairOrdersContent {...props} />
    </Suspense>
  )
}
