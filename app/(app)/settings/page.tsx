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

/** Shown while the user still has a temporary password from an Admin. */
async function TemporaryPasswordNotice() {
  const profile = await getMyProfile()
  if (!profile.mustChangePassword) return null
  return (
    <div role="alert" className="rounded-md border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">
      <p className="font-medium">You are using a temporary password.</p>
      <p>Choose your own password below. The rest of the app opens as soon as you save it.</p>
    </div>
  )
}

export default function SettingsPage() {
  return (
    <>
      <PageHeader title="Settings" description="Your details and your password." />
      <Suspense fallback={null}>
        <TemporaryPasswordNotice />
      </Suspense>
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
