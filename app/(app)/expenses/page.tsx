import type { Metadata } from "next"
import Link from "next/link"
import { Suspense } from "react"
import { Plus } from "lucide-react"
import { PageHeader } from "@/components/layout/page-header"
import { PageSkeleton } from "@/components/layout/page-skeleton"
import { Button } from "@/components/ui/button"
import { ExpensesTable } from "@/features/expenses/components/expenses-table"
import { expenseListParams, pageExpenses } from "@/features/expenses/expenses.queries"
import { rolesFor } from "@/lib/dal/permissions"
import { requireRole } from "@/lib/dal/user"

export const metadata: Metadata = { title: "Expenses" }

async function ExpensesContent({ searchParams }: PageProps<"/expenses">) {
  await requireRole(rolesFor("expenses.view"))
  const sp = await searchParams
  const result = await pageExpenses(expenseListParams(sp))

  return (
    <>
      <PageHeader
        title="Expenses"
        description={result.showEnteredBy ? "What the shop spent, on repair orders or as overhead. Only completed expenses count toward profit." : "The expenses you entered. A Manager completes them."}
        actions={
          result.canAdd ? (
            <Button asChild>
              <Link href="/expenses/new"><Plus /> Add expense</Link>
            </Button>
          ) : null
        }
      />
      <ExpensesTable rows={result.rows} showEnteredBy={result.showEnteredBy} paging={result.paging} />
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
