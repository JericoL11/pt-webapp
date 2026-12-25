"use client"

import { useActionState, useEffect } from "react"
import { useFocusFirstError } from "@/components/layout/use-focus-first-error"
import { useSuccessToast } from "@/components/layout/use-success-toast"
import { Button } from "@/components/ui/button"
import { Field, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Spinner } from "@/components/ui/spinner"
import { changePassword } from "@/features/auth/auth.actions"

export function ChangePasswordForm() {
  const [state, action, pending] = useActionState(changePassword, null)
  const formRef = useFocusFirstError(state)
  const errors = state && !state.ok ? state.fieldErrors : undefined

  useSuccessToast(state, (saved) => saved)
  useEffect(() => {
    if (state?.ok) formRef.current?.reset()
  }, [state, formRef])

  const fields = [
    { name: "currentPassword", label: "Current password", autoComplete: "current-password" },
    { name: "newPassword", label: "New password", autoComplete: "new-password" },
    { name: "confirmPassword", label: "Repeat new password", autoComplete: "new-password" },
  ] as const

  return (
    <form ref={formRef} action={action} className="max-w-sm space-y-5" noValidate>
      <FieldGroup>
        {fields.map((f) => (
          <Field key={f.name} data-invalid={Boolean(errors?.[f.name])}>
            <FieldLabel htmlFor={f.name}>{f.label}</FieldLabel>
            <Input
              id={f.name}
              name={f.name}
              type="password"
              autoComplete={f.autoComplete}
              aria-invalid={Boolean(errors?.[f.name])}
            />
            <FieldError errors={errors?.[f.name]?.map((message) => ({ message }))} />
          </Field>
        ))}
      </FieldGroup>

      {state && !state.ok && !errors ? (
        <p role="alert" className="text-sm text-destructive">
          {state.error}
        </p>
      ) : null}

      <Button type="submit" disabled={pending}>
        {pending ? <Spinner /> : null}
        {pending ? "Saving…" : "Change password"}
      </Button>
    </form>
  )
}
