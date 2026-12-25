"use client"

import Link from "next/link"
import { useRouter } from "next/navigation"
import { useActionState, useEffect, useState } from "react"
import { toast } from "sonner"
import type { ActionResult, Saved } from "@/lib/action-result"
import { PasswordInput } from "@/components/layout/password-input"
import { useFocusFirstError } from "@/components/layout/use-focus-first-error"
import { Button } from "@/components/ui/button"
import { Field, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { signIn } from "@/features/auth/auth.actions"
import { FullScreenLoading } from "@/components/layout/full-screen-loading"

export function LoginForm({ next }: { next: string }) {
  const router = useRouter()
  // Set once the server says "signed in". The session cookie makes Next re-render /login, and the page then redirects to
  // the dashboard, which removes this form before React commits the action's result. So the toast and the overlay cannot
  // wait for `state`: they start here, as soon as the answer arrives, and the overlay stays up until the page is replaced.
  const [signedIn, setSignedIn] = useState(false)
  // Next keeps a page you left mounted but hidden, and brings it back as it was. Without this, signing out would show the
  // login form with the old overlay still on top and the button disabled. React runs this cleanup when the page is hidden.
  useEffect(() => {
    return () => setSignedIn(false)
  }, [])
  const [state, action, pending] = useActionState(async (previous: ActionResult<Saved> | null, formData: FormData) => {
    const result = await signIn(previous, formData)
    if (result.ok) {
      setSignedIn(true)
      toast.success(result.data.message)
      router.replace(result.data.next ?? "/")
    }
    return result
  }, null)
  const formRef = useFocusFirstError(state)
  const errors = state && !state.ok ? state.fieldErrors : undefined
  // From the click until the dashboard is on screen: the action is pending, then the page is navigating away.
  const signingIn = pending || signedIn

  return (
    <form ref={formRef} action={action} className="space-y-5" noValidate>
      <input type="hidden" name="next" value={next} />
      <FieldGroup>
        <Field data-invalid={Boolean(errors?.username)}>
          <FieldLabel htmlFor="username">Username</FieldLabel>
          <Input
            id="username"
            name="username"
            autoComplete="username"
            autoCapitalize="none"
            spellCheck={false}
            autoFocus
            defaultValue={state && !state.ok ? state.values?.username : ""}
            aria-invalid={Boolean(errors?.username)}
          />
          <FieldError errors={errors?.username?.map((message) => ({ message }))} />
        </Field>
        <Field data-invalid={Boolean(errors?.password)}>
          <FieldLabel htmlFor="password">Password</FieldLabel>
          <PasswordInput
            id="password"
            name="password"
            skipEyeOnTab
            autoComplete="current-password"
            aria-invalid={Boolean(errors?.password)}
          />
          <FieldError errors={errors?.password?.map((message) => ({ message }))} />
        </Field>
      </FieldGroup>

      {state && !state.ok && !errors ? (
        <p role="alert" className="text-sm text-destructive">
          {state.error}
        </p>
      ) : null}

      <Button type="submit" className="w-full" disabled={signingIn}>
        {signingIn ? "Signing in…" : "Sign in"}
      </Button>

      <div className="text-center">
        <Link
          href="/forgot-password"
          className="inline-flex min-h-10 items-center text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
        >
          Forgot password?
        </Link>
      </div>

      {/* The same full-screen page the app shows while it opens, so signing in is one loading page, not two. */}
      {signingIn ? <FullScreenLoading /> : null}
    </form>
  )
}
