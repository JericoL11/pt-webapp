import type { Metadata } from "next"
import { redirect } from "next/navigation"
import { Suspense } from "react"
import { AuthCard } from "@/components/layout/auth-card"
import { Skeleton } from "@/components/ui/skeleton"
import { LoginForm } from "@/features/auth/components/login-form"
import { getCurrentUser } from "@/lib/dal/user"

export const metadata: Metadata = { title: "Sign in" }

/** Reads the URL and the session at request time, so it sits inside <Suspense>. */
async function LoginGate({ searchParams }: PageProps<"/login">) {
  const { reason } = await searchParams
  // Already signed in with an active profile: skip the form. A session without an
  // active profile falls through to the form, so there is no redirect loop.
  if (await getCurrentUser()) redirect("/")
  return (
    <>
      {reason === "idle" ? (
        <p role="status" className="mb-4 rounded-md bg-muted p-3 text-sm">
          You were signed out after 30 minutes without activity. Sign in again.
        </p>
      ) : null}
      <LoginForm />
    </>
  )
}

export default function LoginPage(props: PageProps<"/login">) {
  return (
    <AuthCard title="PT Cebu Service" description="Sign in with your username and password.">
      <Suspense fallback={<Skeleton className="h-48 w-full" />}>
        <LoginGate {...props} />
      </Suspense>
    </AuthCard>
  )
}
