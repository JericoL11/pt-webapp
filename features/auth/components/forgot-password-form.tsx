"use client"

import Link from "next/link"
import { useActionState } from "react"
import { MailCheck } from "lucide-react"
import { useFocusFirstError } from "@/components/layout/use-focus-first-error"
import { Button } from "@/components/ui/button"
import { Field, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Spinner } from "@/components/ui/spinner"
import { requestPasswordReset } from "@/features/auth/auth.actions"

export function ForgotPasswordForm() {
  const [state, action, pending] = useActionState(requestPasswordReset, null)
  const formRef = useFocusFirstError(state)
  const errors = state && !state.ok ? state.fieldErrors : undefined

  if (state?.ok) {
    return (
      <div className="space-y-4 text-sm">
        <div className="flex items-start gap-3 rounded-md border bg-muted/40 p-3">
          <MailCheck className="mt-0.5 size-5 shrink-0 text-primary" />
          <p>
            If this email belongs to an account, we&apos;ve sent a link to choose a new password.
            It expires in 1 hour.
          </p>
        </div>
        <p className="text-muted-foreground">
          No email after a few minutes? Check your spam folder. If your account has no email on
          file, or you&apos;re not sure which email it uses, ask an Admin to reset your password.
        </p>
        <Button asChild variant="outline" className="w-full">
          <Link href="/login">Back to sign in</Link>
        </Button>
      </div>
    )
  }

  return (
    <form ref={formRef} action={action} className="space-y-5" noValidate>
      <FieldGroup>
        <Field data-invalid={Boolean(errors?.email)}>
          <FieldLabel htmlFor="email">Email</FieldLabel>
          <Input
            id="email"
            name="email"
            type="email"
            inputMode="email"
            autoComplete="email"
            autoCapitalize="none"
            spellCheck={false}
            autoFocus
            aria-invalid={Boolean(errors?.email)}
          />
          <FieldError errors={errors?.email?.map((message) => ({ message }))} />
        </Field>
      </FieldGroup>
      <Button type="submit" className="w-full" disabled={pending}>
        {pending ? <Spinner /> : null}
        {pending ? "Sending…" : "Send reset link"}
      </Button>
      <p className="text-center text-sm">
        <Link href="/login" className="text-muted-foreground underline-offset-4 hover:underline">
          Back to sign in
        </Link>
      </p>
    </form>
  )
}
