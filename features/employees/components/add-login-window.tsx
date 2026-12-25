"use client"

import Link from "next/link"
import { useActionState } from "react"
import { KeyRound } from "lucide-react"
import { TemporaryPasswordBox } from "@/components/layout/temporary-password-box"
import { useFocusFirstError } from "@/components/layout/use-focus-first-error"
import { useSuccessToast } from "@/components/layout/use-success-toast"
import { Button } from "@/components/ui/button"
import { FieldGroup } from "@/components/ui/field"
import { Spinner } from "@/components/ui/spinner"
import { addEmployeeLogin } from "@/features/employees/employees.actions"
import { LoginFields } from "@/features/employees/components/employee-form"

/**
 * The inside of the Add login window on the Login requests page. After a save the page refreshes and the person leaves
 * the list, so this keeps showing the one-time password (the state lives here) until the window is closed.
 */
export function AddLoginWindow({ employee, closeHref }: { employee: { id: string; fullName: string; employeeNo: string; type: "office" | "field"; email: string; suggestedUsername: string }; closeHref: string }) {
  const [state, action, pending] = useActionState(addEmployeeLogin, null)
  const formRef = useFocusFirstError(state)
  useSuccessToast(state, () => ({ message: `A login was created for ${employee.fullName}.` }))
  const errors = state && !state.ok ? state.fieldErrors : undefined
  const values = state && !state.ok ? state.values : undefined

  if (state?.ok) {
    return (
      <div className="space-y-4">
        <p className="text-sm text-muted-foreground">
          The login was created. {employee.fullName} must choose their own password when they first sign in.
        </p>
        <TemporaryPasswordBox username={state.data.username} password={state.data.temporaryPassword} />
        <Button asChild><Link href={closeHref}>Done</Link></Button>
      </div>
    )
  }

  return (
    <form ref={formRef} action={action} className="space-y-4" noValidate>
      <input type="hidden" name="employeeId" value={employee.id} />
      <FieldGroup>
        <LoginFields errors={errors} values={values} idPrefix="request" suggestedUsername={employee.suggestedUsername} roles={employee.type === "field" ? ["mechanic"] : undefined} askEmail={!employee.email.trim()} />
        <p className="text-sm text-muted-foreground">
          {employee.type === "field" ? "A mechanic signs in as a Mechanic and sees only their own tasks. " : ""}A temporary password is generated and shown once. {employee.fullName} must choose their own when they first sign in.
        </p>
        {state && !state.ok && !errors ? <p role="alert" className="text-sm text-destructive">{state.error}</p> : null}
        <div className="flex flex-wrap gap-2">
          <Button type="submit" disabled={pending}>
            {pending ? <Spinner /> : <KeyRound />}
            {pending ? "Creating…" : "Create login"}
          </Button>
          <Button asChild variant="outline"><Link href={closeHref}>Cancel</Link></Button>
        </div>
      </FieldGroup>
    </form>
  )
}
