import type { Metadata } from "next"
import { redirect } from "next/navigation"
import { Suspense } from "react"
import { AuthCard } from "@/components/layout/auth-card"
import { Skeleton } from "@/components/ui/skeleton"
import { ResetPasswordForm } from "@/features/auth/components/reset-password-form"
import { hasRecoverySession } from "@/features/auth/recovery"

export const metadata: Metadata = { title: "Choose a new password" }

/** Only a session opened from the email link (in the last 15 minutes) may set a password here. */
async function RecoveryGate() {
  if (!(await hasRecoverySession())) redirect("/forgot-password?error=link")
  return <ResetPasswordForm />
}

export default function ResetPasswordPage() {
  return (
    <AuthCard title="Choose a new password" description="Use at least 8 characters. Other devices signed in to your account are signed out within an hour.">
      <Suspense fallback={<Skeleton className="h-40 w-full" />}>
        <RecoveryGate />
      </Suspense>
    </AuthCard>
  )
}
