import type { Metadata } from "next"
import Link from "next/link"
import { Suspense } from "react"
import { Search, UserPlus } from "lucide-react"
import { ListPagination, listHref } from "@/components/layout/list-pagination"
import { SelectField } from "@/components/layout/select-field"
import { PageHeader } from "@/components/layout/page-header"
import { PageSkeleton } from "@/components/layout/page-skeleton"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { UsersTable } from "@/features/users/components/users-table"
import { listUsers } from "@/features/users/users.queries"
import { ROLE_LABELS, ROLE_VALUES } from "@/lib/auth/roles"
import { rolesFor } from "@/lib/dal/permissions"
import { requireRole } from "@/lib/dal/user"
import { firstParam, oneOf, pageParam } from "@/lib/search-params"

export const metadata: Metadata = { title: "Users & roles" }

async function UsersContent({ searchParams }: PageProps<"/admin/users">) {
  const admin = await requireRole(rolesFor("users.manage"))
  const sp = await searchParams
  const q = firstParam(sp.q)
  const role = oneOf(sp.role, ROLE_VALUES)
  const status = oneOf(sp.status, ["active", "inactive"] as const)
  const result = await listUsers({ q, role, status, page: pageParam(sp.page) })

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
      <form className="flex flex-wrap items-center gap-2" role="search">
        <Input name="q" defaultValue={q} placeholder="Search username, name or email" className="max-w-sm" aria-label="Search" />
        <SelectField
          name="role" defaultValue={role ?? ""} className="w-44" aria-label="Role" emptyLabel="All roles"
          options={ROLE_VALUES.map((r) => ({ value: r, label: ROLE_LABELS[r] }))}
        />
        <SelectField
          name="status" defaultValue={status ?? ""} className="w-40" aria-label="Status" emptyLabel="All statuses"
          options={[{ value: "active", label: "Active" }, { value: "inactive", label: "Switched off" }]}
        />
        <Button type="submit" variant="secondary"><Search /> Search</Button>
        {q || role || status ? <Button asChild variant="ghost"><Link href="/admin/users">Clear</Link></Button> : null}
      </form>
      <UsersTable rows={result.rows} currentUserId={admin.id} />
      <ListPagination
        page={result.page}
        pageCount={result.pageCount}
        total={result.total}
        hrefForPage={(p) => listHref("/admin/users", { q, role, status }, p)}
      />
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
