import type { Metadata } from "next"
import Link from "next/link"
import { notFound } from "next/navigation"
import { Suspense } from "react"
import { Pencil, Wrench } from "lucide-react"
import { z } from "zod"
import { CreatedAt } from "@/components/layout/created-at"
import { Detail } from "@/components/layout/detail"
import { PageBreadcrumb } from "@/components/layout/page-breadcrumb"
import { PageHeader } from "@/components/layout/page-header"
import { PageSkeleton } from "@/components/layout/page-skeleton"
import { RecordTabs } from "@/components/layout/record-tabs"
import { SectionCard } from "@/components/layout/section-card"
import { StatusBadge } from "@/components/layout/status-badge"
import { Button } from "@/components/ui/button"
import { RecordHistory } from "@/features/audit/record-history"
import { DeleteMechanicButton } from "@/features/mechanics/components/delete-mechanic-button"
import { getMechanic } from "@/features/mechanics/mechanics.queries"
import { POSITION_LABELS } from "@/features/mechanics/mechanics.schema"
import { can, rolesFor } from "@/lib/dal/permissions"
import { requireRole } from "@/lib/dal/user"
import { formatMoney } from "@/lib/format"
import { oneOf } from "@/lib/search-params"

export const metadata: Metadata = { title: "Mechanic" }

async function MechanicContent({ params, searchParams }: PageProps<"/mechanics/[id]">) {
  const user = await requireRole(rolesFor("mechanics.view"))
  const id = z.uuid().safeParse((await params).id)
  if (!id.success) notFound()
  const mechanic = await getMechanic(id.data)
  if (!mechanic) notFound()

  // Pay, editing and the history are for those who manage mechanics.
  const canManage = can(user.role, "mechanics.manage")
  const tab = canManage ? oneOf((await searchParams).tab, ["history"] as const) : undefined
  const base = `/mechanics/${mechanic.id}`
  const name = `${mechanic.firstName} ${mechanic.lastName}`

  return (
    <>
      <PageBreadcrumb items={[{ label: "Mechanics", href: "/mechanics" }, { label: name }]} />
      <PageHeader
        title={name}
        description={mechanic.employeeNo}
        actions={
          canManage ? (
            <>
              <Button asChild variant="outline"><Link href={`${base}/edit`}><Pencil /> Edit</Link></Button>
              <DeleteMechanicButton id={mechanic.id} name={name} />
            </>
          ) : null
        }
      />
      <div className="flex flex-wrap items-center gap-2">
        <StatusBadge status={mechanic.isActive ? "active" : "inactive"} />
      </div>
      {canManage ? (
        <RecordTabs
          tabs={[
            { label: "Details", href: base, active: tab !== "history" },
            { label: "History", href: `${base}?tab=history`, active: tab === "history" },
          ]}
        />
      ) : null}
      {tab === "history" ? (
        <Suspense fallback={<PageSkeleton />}>
          <RecordHistory tableName="employees" recordId={mechanic.id} />
        </Suspense>
      ) : (
        <SectionCard title="Mechanic or helper" icon={Wrench}>
          <dl className="grid gap-4 sm:grid-cols-2">
            <Detail label="Position">{POSITION_LABELS[mechanic.position]}</Detail>
            <Detail label="Phone">{mechanic.phone}</Detail>
            <Detail label="Email">{mechanic.email}</Detail>
            <Detail label="Created"><CreatedAt value={mechanic.createdAt} /></Detail>
            {canManage ? <Detail label="Daily rate">{mechanic.dailyRate ? formatMoney(Number(mechanic.dailyRate)) : null}</Detail> : null}
          </dl>
        </SectionCard>
      )}
    </>
  )
}

export default function MechanicPage(props: PageProps<"/mechanics/[id]">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <MechanicContent {...props} />
    </Suspense>
  )
}
