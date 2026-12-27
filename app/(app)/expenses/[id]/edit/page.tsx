import type { Metadata } from "next"
import { notFound, redirect } from "next/navigation"
import { Suspense } from "react"
import { z } from "zod"
import { PageBreadcrumb } from "@/components/layout/page-breadcrumb"
import { PageHeader } from "@/components/layout/page-header"
import { PageSkeleton } from "@/components/layout/page-skeleton"
import { ExpenseForm } from "@/features/expenses/components/expense-form"
import { getExpense, getFormOptions } from "@/features/expenses/expenses.queries"
import { CATEGORY_LABELS } from "@/features/expenses/expenses.schema"
import { can, rolesFor } from "@/lib/dal/permissions"
import { requireRole } from "@/lib/dal/user"
import { firstParam } from "@/lib/search-params"

export const metadata: Metadata = { title: "Edit expense" }

async function EditExpenseContent({ params, searchParams }: PageProps<"/expenses/[id]/edit">) {
  const user = await requireRole(rolesFor("expenses.edit"))
  const id = z.uuid().safeParse((await params).id)
  if (!id.success) notFound()
  const expense = await getExpense(id.data)
  if (!expense) notFound()
  // Only a pending expense can be edited; a completed or cancelled one opens read-only on its details page.
  if (expense.status !== "pending" || expense.category === "daily_rate" || (expense.category === "overtime" && !can(user.role, "expenses.overtime"))) redirect(`/expenses/${expense.id}`)
  const options = await getFormOptions(expense.repairOrderId)
  const name = CATEGORY_LABELS[expense.category]
  // Came from a repair order: keep that thread, so the details page after saving still leads back to it.
  const from = firstParam((await searchParams).from)
  const detailsHref = from && from === expense.repairOrderId ? `/expenses/${expense.id}?from=${from}` : `/expenses/${expense.id}`

  return (
    <>
      <PageBreadcrumb items={[{ label: "Expenses", href: "/expenses" }, { label: name, href: detailsHref }, { label: "Edit" }]} />
      <PageHeader title={`Edit ${name.toLowerCase()} expense`} description="Change the details or the receipts. Nothing changes until you save, and your changes are recorded in the History." />
      <ExpenseForm expense={expense} options={options} defaultDate={expense.expenseDate} nextHref={detailsHref} cancelHref={detailsHref} />
    </>
  )
}

export default function EditExpensePage(props: PageProps<"/expenses/[id]/edit">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <EditExpenseContent {...props} />
    </Suspense>
  )
}
