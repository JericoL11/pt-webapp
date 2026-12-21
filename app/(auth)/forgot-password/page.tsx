import type { Metadata } from "next"
import { Suspense } from "react"
import { AuthCard } from "@/components/layout/auth-card"
import { ForgotPasswordForm } from "@/features/auth/components/forgot-password-form"

export const metadata: Metadata = { title: "Forgot password" }

async function LinkProblem({ searchParams }: PageProps<"/forgot-password">) {
  const { error } = await searchParams
  if (error !== "link") return null
  return (
    <p role="alert" className="mb-4 rounded-md border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">
      That reset link has expired or was already used. Request a new one below.
    </p>
  )
}

export default function ForgotPasswordPage(props: PageProps<"/forgot-password">) {
  return (
    <AuthCard title="Forgot password" description="Enter the email address on your account. We'll send you a link to choose a new password.">
      <Suspense fallback={null}>
        <LinkProblem {...props} />
      </Suspense>
      <ForgotPasswordForm />
    </AuthCard>
  )
}
