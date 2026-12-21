import type { Metadata } from "next"
import { redirect } from "next/navigation"
import { Suspense } from "react"
import { AuthCard } from "@/components/layout/auth-card"
import { Skeleton } from "@/components/ui/skeleton"
import { LoginForm } from "@/features/auth/components/login-form"
import { loadUser } from "@/lib/dal/user"

export const metadata: Metadata = { title: "Sign in" }

function safeNext(value: string | string[] | undefined) {
  const next = typeof value === "string" ? value : ""
  return next.startsWith("/") && !next.startsWith("//") && !next.startsWith("/\\") ? next : "/"
}

/** Reads the URL and the session at request time, so it sits inside <Suspense>. */
async function LoginGate({ searchParams }: PageProps<"/login">) {
  const next = safeNext((await searchParams).next)
  // Already signed in with an active profile: skip the form. A session without an
  // active profile falls through to the form, so there is no redirect loop.
  if (await loadUser()) redirect(next)
  return <LoginForm next={next} />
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
