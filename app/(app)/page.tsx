import type { Metadata } from "next"
import { redirect } from "next/navigation"
import { Suspense } from "react"
import { PageHeader } from "@/components/layout/page-header"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Skeleton } from "@/components/ui/skeleton"
import { can } from "@/lib/dal/permissions"
import { requireUser } from "@/lib/dal/user"

export const metadata: Metadata = { title: "Dashboard" }

async function Greeting() {
  const user = await requireUser()
  // A mechanic's home is their own tasks.
  if (!can(user.role, "dashboard.view")) redirect("/scheduler")
  return <PageHeader title={`Welcome, ${user.name.split(" ")[0]}`} description="Here is where your day starts." />
}

export default function DashboardPage() {
  return (
    <>
      <Suspense fallback={<Skeleton className="h-14 w-72" />}>
        <Greeting />
      </Suspense>
      <Card>
        <CardHeader>
          <CardTitle>You are signed in</CardTitle>
          <CardDescription>
            Repair orders, the scheduler, customers, expenses and reports are added one step at a
            time. They appear in the sidebar as they are finished.
          </CardDescription>
        </CardHeader>
        <CardContent className="text-sm text-muted-foreground">
          The full dashboard (today&apos;s jobs, collectibles, monthly profit) arrives in the
          Dashboard step.
        </CardContent>
      </Card>
    </>
  )
}
