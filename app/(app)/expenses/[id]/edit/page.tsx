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
import { rolesFor } from "@/lib/dal/permissions"
import { requireRole } from "@/lib/dal/user"

export const metadata: Metadata = { title: "Edit expense" }

async function EditExpenseContent({ params }: PageProps<"/expenses/[id]/edit">) {
  await requireRole(rolesFor("expenses.edit"))
  const id = z.uuid().safeParse((await params).id)
  if (!id.success) notFound()
  const [expense, options] = await Promise.all([getExpense(id.data), getFormOptions()])
  if (!expense) notFound()
  // Only a pending expense can be edited; a completed or cancelled one opens read-only on its details page.
  if (expense.status !== "pending") redirect(`/expenses/${expense.id}`)
  const name = CATEGORY_LABELS[expense.category]

  return (
    <>
      <PageBreadcrumb items={[{ label: "Expenses", href: "/expenses" }, { label: name, href: `/expenses/${expense.id}` }, { label: "Edit" }]} />
      <PageHeader title={`Edit ${name.toLowerCase()} expense`} description="Change the details. Receipts are added or removed on the expense’s page. Your changes are recorded in the History." />
      <ExpenseForm expense={expense} options={options} defaultDate={expense.expenseDate} cancelHref={`/expenses/${expense.id}`} />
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
