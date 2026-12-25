import type { Metadata } from "next"
import Link from "next/link"
import { Suspense } from "react"
import { Plus } from "lucide-react"
import { PageHeader } from "@/components/layout/page-header"
import { PageSkeleton } from "@/components/layout/page-skeleton"
import { UrlDialog } from "@/components/layout/url-dialog"
import { Button } from "@/components/ui/button"
import { MechanicsTable } from "@/features/mechanics/components/mechanics-table"
import { listMechanics } from "@/features/mechanics/mechanics.queries"
import { rolesFor } from "@/lib/dal/permissions"
import { MechanicForm } from "@/features/mechanics/components/mechanic-form"
import { requireRole } from "@/lib/dal/user"
import { firstParam } from "@/lib/search-params"

export const metadata: Metadata = { title: "Mechanics" }

async function MechanicsContent({ searchParams }: PageProps<"/mechanics">) {
  await requireRole(rolesFor("mechanics.view"))
  const result = await listMechanics()

  // The create window lives in the URL (?new=1).
  const adding = result.canManage && firstParam((await searchParams).new) === "1"

  return (
    <>
      <PageHeader
        title="Mechanics"
        description="Mechanics and helpers who work on repair orders. They do not sign in to the app."
        actions={
          result.canManage ? (
            <Button asChild>
              <Link href="/mechanics?new=1" scroll={false}><Plus /> Add mechanic</Link>
            </Button>
          ) : null
        }
      />
      <MechanicsTable rows={result.rows} canManage={result.canManage} />
      <UrlDialog open={adding} closeHref="/mechanics" title="Add mechanic" description="Add a mechanic or helper. They get the next MEC number automatically.">
        {adding ? <MechanicForm cancelHref="/mechanics" /> : null}
      </UrlDialog>
    </>
  )
}

export default function MechanicsPage(props: PageProps<"/mechanics">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <MechanicsContent {...props} />
    </Suspense>
  )
}
