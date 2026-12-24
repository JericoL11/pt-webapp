import type { Metadata } from "next"
import Link from "next/link"
import { Suspense } from "react"
import { UserPlus } from "lucide-react"
import { PageHeader } from "@/components/layout/page-header"
import { PageSkeleton } from "@/components/layout/page-skeleton"
import { Button } from "@/components/ui/button"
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
        actions={
          <Button asChild>
            <Link href="/admin/employees/new"><UserPlus /> Register employee</Link>
          </Button>
        }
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
