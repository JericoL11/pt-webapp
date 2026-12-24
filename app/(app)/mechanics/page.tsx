import type { Metadata } from "next"
import Link from "next/link"
import { Suspense } from "react"
import { Plus } from "lucide-react"
import { PageHeader } from "@/components/layout/page-header"
import { PageSkeleton } from "@/components/layout/page-skeleton"
import { Button } from "@/components/ui/button"
import { MechanicsTable } from "@/features/mechanics/components/mechanics-table"
import { listMechanics } from "@/features/mechanics/mechanics.queries"
import { rolesFor } from "@/lib/dal/permissions"
import { requireRole } from "@/lib/dal/user"

export const metadata: Metadata = { title: "Mechanics" }

async function MechanicsContent() {
  await requireRole(rolesFor("mechanics.view"))
  const result = await listMechanics()

  return (
    <>
      <PageHeader
        title="Mechanics"
        description="Mechanics and helpers who work on repair orders. They do not sign in to the app."
        actions={
          result.canManage ? (
            <Button asChild>
              <Link href="/mechanics/new"><Plus /> Add mechanic</Link>
            </Button>
          ) : null
        }
      />
      <MechanicsTable rows={result.rows} canManage={result.canManage} />
    </>
  )
}

export default function MechanicsPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <MechanicsContent />
    </Suspense>
  )
}
