import type { Metadata } from "next"
import { Suspense } from "react"
import { DownloadButton } from "@/components/layout/download-button"
import { PageHeader } from "@/components/layout/page-header"
import { PageSkeleton } from "@/components/layout/page-skeleton"
import { UpdatesTable } from "@/features/system-updates/components/updates-table"
import { SYSTEM_UPDATES } from "@/features/system-updates/updates"
import { rolesFor } from "@/lib/dal/permissions"
import { requireRole } from "@/lib/dal/user"

export const metadata: Metadata = { title: "System updates" }

async function UpdatesContent() {
  await requireRole(rolesFor("updates.view"))
  return (
    <>
      <PageHeader
        title="System updates"
        description="Changes made to the existing features, with what the client asked for."
        actions={<DownloadButton href="/admin/updates/export" />}
      />
      <UpdatesTable rows={SYSTEM_UPDATES} />
    </>
  )
}

export default function UpdatesPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <UpdatesContent />
    </Suspense>
  )
}
