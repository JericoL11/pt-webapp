import type { Metadata } from "next"
import { Suspense } from "react"
import { PageBreadcrumb } from "@/components/layout/page-breadcrumb"
import { PageHeader } from "@/components/layout/page-header"
import { PageSkeleton } from "@/components/layout/page-skeleton"
import { ExpenseForm } from "@/features/expenses/components/expense-form"
import { getFormOptions } from "@/features/expenses/expenses.queries"
import { todayInManila } from "@/lib/dates"
import { rolesFor } from "@/lib/dal/permissions"
import { requireRole } from "@/lib/dal/user"
import { firstParam } from "@/lib/search-params"

export const metadata: Metadata = { title: "Add expense" }

async function NewExpenseContent({ searchParams }: PageProps<"/expenses/new">) {
  await requireRole(rolesFor("expenses.create"))
  const [options, defaultDate, sp] = await Promise.all([getFormOptions(), todayInManila(), searchParams])
  const repairOrder = firstParam(sp.repairOrder)

  return (
    <>
      <PageBreadcrumb items={[{ label: "Expenses", href: "/expenses" }, { label: "Add expense" }]} />
      <PageHeader title="Add expense" description="A Manager or Admin completes it later, and then it counts toward profit." />
      <ExpenseForm
        options={options}
        defaultDate={defaultDate}
        defaultRepairOrderId={options.repairOrders.some((o) => o.id === repairOrder) ? repairOrder : undefined}
        cancelHref="/expenses"
      />
    </>
  )
}

export default function NewExpensePage(props: PageProps<"/expenses/new">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <NewExpenseContent {...props} />
    </Suspense>
  )
}
