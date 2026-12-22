import type { Metadata } from "next"
import Link from "next/link"
import { Suspense } from "react"
import { Plus } from "lucide-react"
import { FilterSubmit, ListFilters } from "@/components/layout/list-filters"
import { LoadMore } from "@/components/layout/load-more"
import { PageHeader } from "@/components/layout/page-header"
import { StatusCards } from "@/components/layout/status-cards"
import { PageSkeleton } from "@/components/layout/page-skeleton"
import { SelectField } from "@/components/layout/select-field"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { ExpensesTable } from "@/features/expenses/components/expenses-table"
import { listExpenses } from "@/features/expenses/expenses.queries"
import { CATEGORY_LABELS, EXPENSE_CATEGORIES } from "@/features/expenses/expenses.schema"
import { rolesFor } from "@/lib/dal/permissions"
import { requireRole } from "@/lib/dal/user"
import { formatMoney } from "@/lib/format"
import { firstParam, limitParam, listHref, LIST_PAGE_SIZE, oneOf } from "@/lib/search-params"

export const metadata: Metadata = { title: "Expenses" }

const STATUSES = ["pending", "completed", "cancelled"] as const

async function ExpensesContent({ searchParams }: PageProps<"/expenses">) {
  await requireRole(rolesFor("expenses.view"))
  const sp = await searchParams
  const q = firstParam(sp.q)
  const status = oneOf(sp.status, STATUSES)
  const category = oneOf(sp.category, EXPENSE_CATEGORIES)
  const result = await listExpenses({ q, status, category, limit: limitParam(sp.limit) })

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
      <ListFilters
        action="/expenses"
        controls={
          <>
            <Input name="q" defaultValue={q} placeholder="Search description, category or repair order" className="max-w-sm" aria-label="Search" />
            {/* The cards above the table choose the status; keep it here so Search does not drop it. */}
            <input type="hidden" name="status" value={status ?? ""} />
            <SelectField
              name="category" defaultValue={category ?? ""} className="w-48" aria-label="Category" emptyLabel="All categories"
              options={EXPENSE_CATEGORIES.map((c) => ({ value: c, label: CATEGORY_LABELS[c] }))}
            />
            <FilterSubmit icon="search">Search</FilterSubmit>
            {q || status || category ? <Button asChild variant="ghost"><Link href="/expenses">Clear</Link></Button> : null}
          </>
        }
      >
        <StatusCards
          path="/expenses" params={{ q, status, category }} active={status} counts={result.counts}
          options={[{ value: "pending", label: "Pending" }, { value: "completed", label: "Completed" }, { value: "cancelled", label: "Cancelled" }]}
        />
        <ExpensesTable rows={result.rows} showEnteredBy={result.showEnteredBy} />
        {result.total > 0 ? (
          <p className="text-sm text-muted-foreground">
            {result.total} {result.total === 1 ? "expense" : "expenses"} match. Completed: <span className="font-medium text-foreground tabular-nums">{formatMoney(result.completedTotal)}</span>
          </p>
        ) : null}
        <LoadMore shown={result.rows.length} total={result.total} nextHref={listHref("/expenses", { q, status, category }, result.rows.length + LIST_PAGE_SIZE)} />
      </ListFilters>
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
