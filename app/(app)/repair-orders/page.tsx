import type { Metadata } from "next"
import Link from "next/link"
import { Suspense } from "react"
import { z } from "zod"
import { Plus } from "lucide-react"
import { FilterSubmit, ListFilters } from "@/components/layout/list-filters"
import { LoadMore } from "@/components/layout/load-more"
import { PageHeader } from "@/components/layout/page-header"
import { StatusCards } from "@/components/layout/status-cards"
import { PageSkeleton } from "@/components/layout/page-skeleton"
import { SelectField } from "@/components/layout/select-field"
import { UrlDialog } from "@/components/layout/url-dialog"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { OrderReport, OrderReportSkeleton } from "@/features/scheduler/components/order-report"
import { RepairOrdersTable } from "@/features/repair-orders/components/repair-orders-table"
import { listRepairOrders } from "@/features/repair-orders/repair-orders.queries"
import { can, rolesFor } from "@/lib/dal/permissions"
import { requireRole } from "@/lib/dal/user"
import { firstParam, limitParam, listHref, LIST_PAGE_SIZE, oneOf } from "@/lib/search-params"

export const metadata: Metadata = { title: "Repair orders" }

const STATUSES = ["pending", "completed", "cancelled"] as const
const PAYMENTS = ["unpaid", "partial", "paid"] as const

async function RepairOrdersContent({ searchParams }: PageProps<"/repair-orders">) {
  const user = await requireRole(rolesFor("repairOrders.view"))
  const sp = await searchParams
  const q = firstParam(sp.q)
  const status = oneOf(sp.status, STATUSES)
  const payment = oneOf(sp.payment, PAYMENTS)
  const result = await listRepairOrders({ q, status, payment, limit: limitParam(sp.limit) })

  // The mechanics' report window (?report=<order id>) is back office only: Staff cannot see other people's tasks.
  const canReport = can(user.role, "scheduler.assign")
  const parsedReport = z.uuid().safeParse(firstParam(sp.report))
  const reportId = canReport && parsedReport.success ? parsedReport.data : undefined
  const reportOrder = reportId ? result.rows.find((r) => r.id === reportId) : undefined
  const limit = result.rows.length > LIST_PAGE_SIZE ? result.rows.length : undefined
  const listPath = listHref("/repair-orders", { q, status, payment }, limit)
  const reportHref = (id: string) => listHref("/repair-orders", { q, status, payment, report: id }, limit)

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
      <ListFilters
        action="/repair-orders"
        controls={
          <>
            <Input name="q" defaultValue={q} placeholder="Search number, customer or plate" className="max-w-sm" aria-label="Search" />
            {/* The cards above the table choose the status; keep it here so Search does not drop it. */}
            <input type="hidden" name="status" value={status ?? ""} />
            <SelectField
              name="payment" defaultValue={payment ?? ""} className="w-44" aria-label="Payment" emptyLabel="All payments"
              options={[{ value: "unpaid", label: "Unpaid" }, { value: "partial", label: "Partial" }, { value: "paid", label: "Paid" }]}
            />
            <FilterSubmit icon="search">Search</FilterSubmit>
            {q || status || payment ? <Button asChild variant="ghost"><Link href="/repair-orders">Clear</Link></Button> : null}
          </>
        }
      >
        <StatusCards
          path="/repair-orders" params={{ q, status, payment }} active={status} counts={result.counts}
          options={[{ value: "pending", label: "Pending" }, { value: "completed", label: "Completed" }, { value: "cancelled", label: "Cancelled" }]}
        />
        <RepairOrdersTable rows={result.rows} reportHref={canReport ? reportHref : undefined} />
        <LoadMore shown={result.rows.length} total={result.total} nextHref={listHref("/repair-orders", { q, status, payment }, result.rows.length + LIST_PAGE_SIZE)} />
      </ListFilters>
      {canReport ? (
        <UrlDialog
          open={Boolean(reportId)} closeHref={listPath} title="Mechanics' report"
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
