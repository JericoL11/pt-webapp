import type { Metadata } from "next"
import { Suspense } from "react"
import { PageHeader } from "@/components/layout/page-header"
import { PageSkeleton } from "@/components/layout/page-skeleton"
import { UsersTable } from "@/features/users/components/users-table"
import { listUsers } from "@/features/users/users.queries"
import { rolesFor } from "@/lib/dal/permissions"
import { requireRole } from "@/lib/dal/user"

export const metadata: Metadata = { title: "Users & roles" }

async function UsersContent() {
  const admin = await requireRole(rolesFor("users.manage"))
  const result = await listUsers()

  return (
    <>
      <PageHeader
        title="Users & roles"
        description="Everyone who can sign in. Change a role, switch a login off, or reset a password."
      />
      <UsersTable rows={result.rows} currentUserId={admin.id} />
    </>
  )
}

export default function UsersPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <UsersContent />
    </Suspense>
  )
}
