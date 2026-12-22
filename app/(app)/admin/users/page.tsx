import type { Metadata } from "next"
import Link from "next/link"
import { Suspense } from "react"
import { UserPlus } from "lucide-react"
import { FilterSubmit, ListFilters } from "@/components/layout/list-filters"
import { LoadMore } from "@/components/layout/load-more"
import { SelectField } from "@/components/layout/select-field"
import { PageHeader } from "@/components/layout/page-header"
import { StatusCards } from "@/components/layout/status-cards"
import { PageSkeleton } from "@/components/layout/page-skeleton"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { UsersTable } from "@/features/users/components/users-table"
import { listUsers } from "@/features/users/users.queries"
import { ALL_ROLE_VALUES, ROLE_LABELS } from "@/lib/auth/roles"
import { rolesFor } from "@/lib/dal/permissions"
import { requireRole } from "@/lib/dal/user"
import { firstParam, oneOf, limitParam, listHref, LIST_PAGE_SIZE } from "@/lib/search-params"

export const metadata: Metadata = { title: "Users & roles" }

async function UsersContent({ searchParams }: PageProps<"/admin/users">) {
  const admin = await requireRole(rolesFor("users.manage"))
  const sp = await searchParams
  const q = firstParam(sp.q)
  const role = oneOf(sp.role, ALL_ROLE_VALUES)
  const status = oneOf(sp.status, ["active", "inactive"] as const)
  const result = await listUsers({ q, role, status, limit: limitParam(sp.limit) })

  return (
    <>
      <PageHeader
        title="Users & roles"
        description="Everyone who can sign in. Change a role, switch a login off, or reset a password."
        actions={
          <Button asChild>
            <Link href="/admin/employees/new"><UserPlus /> Register employee</Link>
          </Button>
        }
      />
      <ListFilters
        action="/admin/users"
        controls={
          <>
            <Input name="q" defaultValue={q} placeholder="Search username, name or email" className="max-w-sm" aria-label="Search" />
            <SelectField
              name="role" defaultValue={role ?? ""} className="w-44" aria-label="Role" emptyLabel="All roles"
              options={ALL_ROLE_VALUES.map((r) => ({ value: r, label: ROLE_LABELS[r] }))}
            />
            {/* The cards above the table choose the status; keep it here so Search does not drop it. */}
            <input type="hidden" name="status" value={status ?? ""} />
            <FilterSubmit icon="search">Search</FilterSubmit>
            {q || role || status ? <Button asChild variant="ghost"><Link href="/admin/users">Clear</Link></Button> : null}
          </>
        }
      >
        <StatusCards
          path="/admin/users" params={{ q, role, status }} active={status} counts={result.counts}
          options={[{ value: "active", label: "Active" }, { value: "inactive", label: "Switched off" }]}
        />
        <UsersTable rows={result.rows} currentUserId={admin.id} />
        <LoadMore shown={result.rows.length} total={result.total} nextHref={listHref("/admin/users", { q, role, status }, result.rows.length + LIST_PAGE_SIZE)} />
      </ListFilters>
    </>
  )
}

export default function UsersPage(props: PageProps<"/admin/users">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <UsersContent {...props} />
    </Suspense>
  )
}
