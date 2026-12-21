import type { Metadata } from "next"
import { Suspense } from "react"
import { PageHeader } from "@/components/layout/page-header"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Skeleton } from "@/components/ui/skeleton"
import { getMyProfile } from "@/features/auth/auth.queries"
import { ChangePasswordForm } from "@/features/auth/components/change-password-form"
import { MyInfo } from "@/features/auth/components/my-info"

export const metadata: Metadata = { title: "Settings" }

async function MyInfoCard() {
  const profile = await getMyProfile()
  return <MyInfo profile={profile} />
}

export default function SettingsPage() {
  return (
    <>
      <PageHeader title="Settings" description="Your details and your password." />
      <Card>
        <CardHeader>
          <CardTitle>My info</CardTitle>
          <CardDescription>
            Only an Admin can change these. Ask an Admin if something is wrong.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Suspense fallback={<Skeleton className="h-40 max-w-xl" />}>
            <MyInfoCard />
          </Suspense>
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>Change password</CardTitle>
          <CardDescription>Use at least 8 characters. You stay signed in on this device.</CardDescription>
        </CardHeader>
        <CardContent>
          <ChangePasswordForm />
        </CardContent>
      </Card>
    </>
  )
}
