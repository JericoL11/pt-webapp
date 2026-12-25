"use client"

import Link from "next/link"
import { useActionState } from "react"
import { useFocusFirstError } from "@/components/layout/use-focus-first-error"
import { useSuccessToast } from "@/components/layout/use-success-toast"
import { Button } from "@/components/ui/button"
import { Field, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Spinner } from "@/components/ui/spinner"
import { resetPassword } from "@/features/auth/auth.actions"

export function ResetPasswordForm() {
  const [state, action, pending] = useActionState(resetPassword, null)
  const formRef = useFocusFirstError(state)
  useSuccessToast(state, (saved) => saved)
  const errors = state && !state.ok ? state.fieldErrors : undefined
  const expired = state && !state.ok && !errors && /expired/i.test(state.error)

  const fields = [
    { name: "newPassword", label: "New password" },
    { name: "confirmPassword", label: "Repeat new password" },
  ] as const

  return (
    <form ref={formRef} action={action} className="space-y-5" noValidate>
      <FieldGroup>
        {fields.map((f, i) => (
          <Field key={f.name} data-invalid={Boolean(errors?.[f.name])}>
            <FieldLabel htmlFor={f.name}>{f.label}</FieldLabel>
            <Input
              id={f.name}
              name={f.name}
              type="password"
              autoComplete="new-password"
              autoFocus={i === 0}
              aria-invalid={Boolean(errors?.[f.name])}
            />
            <FieldError errors={errors?.[f.name]?.map((message) => ({ message }))} />
          </Field>
        ))}
      </FieldGroup>

      {state && !state.ok && !errors ? (
        <p role="alert" className="text-sm text-destructive">
          {state.error}{" "}
          {expired ? (
            <Link href="/forgot-password" className="font-medium underline underline-offset-4">
              Request a new link
            </Link>
          ) : null}
        </p>
      ) : null}

      <Button type="submit" className="w-full" disabled={pending}>
        {pending ? <Spinner /> : null}
        {pending ? "Saving…" : "Save new password"}
      </Button>
    </form>
  )
}
