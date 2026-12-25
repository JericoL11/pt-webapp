import type { Metadata } from "next"
import Link from "next/link"
import { redirect } from "next/navigation"
import { CalendarPlus, Plus, Receipt } from "lucide-react"
import { Suspense } from "react"
import { PageHeader } from "@/components/layout/page-header"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { DashboardContent } from "@/features/dashboard/components/dashboard-content"
import { dayLong } from "@/features/scheduler/week"
import { can } from "@/lib/dal/permissions"
import { requireUser } from "@/lib/dal/user"
import { greetingInManila, todayInManila } from "@/lib/dates"
import { listHref } from "@/lib/search-params"

export const metadata: Metadata = { title: "Dashboard" }

async function Greeting() {
  const user = await requireUser()
  // A mechanic's home is their own tasks.
  if (!can(user.role, "dashboard.view")) redirect("/scheduler")
  const [today, greeting] = await Promise.all([todayInManila(), greetingInManila()])
  // The jobs people start the day with, only for the roles that may do them.
  const actions = (
    <>
      {can(user.role, "repairOrders.edit") ? <Button asChild><Link href="/repair-orders/new"><Plus /> Add repair order</Link></Button> : null}
      {can(user.role, "expenses.create") ? <Button asChild variant="outline"><Link href="/expenses?new=1"><Receipt /> Add expense</Link></Button> : null}
      {can(user.role, "scheduler.assign") ? <Button asChild variant="outline"><Link href={listHref("/scheduler", { task: "new", date: today })}><CalendarPlus /> Add task</Link></Button> : null}
    </>
  )
  return <PageHeader title={`${greeting}, ${user.name.split(" ")[0]}`} description={`Today is ${dayLong(today)}.`} actions={actions} />
}

function DashboardSkeleton() {
  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }, (_, i) => <Skeleton key={i} className="h-24 w-full" />)}
      </div>
      <div className="grid gap-6 lg:grid-cols-2">
        <Skeleton className="h-72 w-full" />
        <Skeleton className="h-72 w-full" />
      </div>
    </div>
  )
}

export default function DashboardPage() {
  return (
    <>
      <Suspense fallback={<Skeleton className="h-14 w-72" />}>
        <Greeting />
      </Suspense>
      <Suspense fallback={<DashboardSkeleton />}>
        <DashboardContent />
      </Suspense>
    </>
  )
}
