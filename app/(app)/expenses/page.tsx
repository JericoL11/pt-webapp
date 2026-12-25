import type { Metadata } from "next"
import Link from "next/link"
import { Suspense } from "react"
import { Plus } from "lucide-react"
import { PageHeader } from "@/components/layout/page-header"
import { PageSkeleton } from "@/components/layout/page-skeleton"
import { UrlDialog } from "@/components/layout/url-dialog"
import { Button } from "@/components/ui/button"
import { ExpenseForm } from "@/features/expenses/components/expense-form"
import { ExpensesTable } from "@/features/expenses/components/expenses-table"
import { expenseListParams, getFormOptions, pageExpenses } from "@/features/expenses/expenses.queries"
import { todayInManila } from "@/lib/dates"
import { rolesFor } from "@/lib/dal/permissions"
import { requireRole } from "@/lib/dal/user"
import { firstParam, listParamsHref } from "@/lib/search-params"

export const metadata: Metadata = { title: "Expenses" }

async function ExpensesContent({ searchParams }: PageProps<"/expenses">) {
  await requireRole(rolesFor("expenses.view"))
  const sp = await searchParams
  const params = expenseListParams(sp)
  const result = await pageExpenses(params)

  // The create window lives in the URL (?new=1); a repair order's page can name itself (&repairOrder=<id>). Closing keeps the list's place.
  const adding = result.canAdd && firstParam(sp.new) === "1"
  const [options, defaultDate] = adding ? await Promise.all([getFormOptions(), todayInManila()]) : [null, ""]
  const repairOrder = firstParam(sp.repairOrder)
  const closeHref = listParamsHref("/expenses", params)

  return (
    <>
      <PageHeader
        title="Expenses"
        description={result.showEnteredBy ? "What the shop spent, on repair orders or as overhead. Only completed expenses count toward profit." : "The expenses you entered. A Manager completes them."}
        actions={
          result.canAdd ? (
            <Button asChild>
              <Link href={`${closeHref}${closeHref.includes("?") ? "&" : "?"}new=1`} scroll={false}><Plus /> Add expense</Link>
            </Button>
          ) : null
        }
      />
      <ExpensesTable rows={result.rows} showEnteredBy={result.showEnteredBy} paging={result.paging} />
      <UrlDialog open={adding} closeHref={closeHref} title="Add expense" description="A Manager or Admin completes it later, and then it counts toward profit.">
        {options ? (
          <ExpenseForm
            options={options}
            defaultDate={defaultDate}
            defaultRepairOrderId={options.repairOrders.some((o) => o.id === repairOrder) ? repairOrder : undefined}
            cancelHref={closeHref}
          />
        ) : null}
      </UrlDialog>
    </>
  )
}

export default function ExpensesPage(props: PageProps<"/expenses">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <ExpensesContent {...props} />
    </Suspense>
  )
}
