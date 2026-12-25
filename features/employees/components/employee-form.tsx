"use client"

import { SectionCard } from "@/components/layout/section-card"
import Link from "next/link"
import { useActionState, useState } from "react"
import { CircleCheck, Eye, KeyRound, UserPlus, UserRound } from "lucide-react"
import { FieldText } from "@/components/layout/field-text"
import { SelectField } from "@/components/layout/select-field"
import { useResultKey } from "@/components/layout/use-result-key"
import { useFocusFirstError } from "@/components/layout/use-focus-first-error"
import { useSuccessToast } from "@/components/layout/use-success-toast"
import { TemporaryPasswordBox } from "@/components/layout/temporary-password-box"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Spinner } from "@/components/ui/spinner"
import { Switch } from "@/components/ui/switch"
import { addEmployeeLogin, registerEmployee, updateEmployee } from "@/features/employees/employees.actions"
import type { EmployeeDetails } from "@/features/employees/employees.queries"
import { ROLE_HELP, ROLE_LABELS, ROLE_VALUES } from "@/lib/auth/roles"
import type { AppRole } from "@/lib/dal/permissions"
import { suggestUsername } from "@/lib/auth/username"

type Errors = Record<string, string[]> | undefined
type Values = Record<string, string> | undefined

/** The employee fields, shared by the registration and edit forms. */
function EmployeeFields({ errors, values }: { errors: Errors; values: Values }) {
  const v = (key: string) => values?.[key] ?? ""
  return (
    <FieldGroup>
      <div className="grid gap-5 sm:grid-cols-2">
        <FieldText name="firstName" label="First name" errors={errors} defaultValue={v("firstName")} required />
        <FieldText name="lastName" label="Last name" errors={errors} defaultValue={v("lastName")} required />
        <FieldText name="jobTitle" label="Job title" errors={errors} defaultValue={v("jobTitle")} />
        <FieldText name="phone" label="Phone" type="tel" inputMode="numeric" maxDigits={11} autoComplete="tel" errors={errors} defaultValue={v("phone")} description="11 digits starting with 09, like 09171234567." />
        <FieldText
          name="email" label="Email" type="email" autoComplete="email" errors={errors} defaultValue={v("email")}
          description="Used to send the password reset link. Each email can belong to one employee."
        />
        <Field data-invalid={Boolean(errors?.accountType)} className="sm:col-span-2">
          <FieldLabel htmlFor="accountType">Type</FieldLabel>
          <SelectField
            id="accountType" name="accountType" defaultValue={v("accountType") || "user"} invalid={Boolean(errors?.accountType)}
            options={[
              { value: "user", label: "Employee", description: "A real person. Can be given tasks in the Scheduler." },
              { value: "system", label: "System account", description: "A login for running the app. Never given tasks." },
            ]}
          />
          <FieldDescription>Choose System account for logins such as the Admin or a test account, so they do not show in the Scheduler.</FieldDescription>
          <FieldError errors={errors?.accountType?.map((message) => ({ message }))} />
        </Field>
      </div>
    </FieldGroup>
  )
}

/* ------------------------------------------------------------------ register */

function RegisterEmployeeFormInner({ onAnother, nextNumber }: { onAnother: () => void; nextNumber: number }) {
  const [state, action, pending] = useActionState(registerEmployee, null)
  const formRef = useFocusFirstError(state)
  // With no password to hand over (and nothing that went wrong), go straight to the new employee. Otherwise the window stays: the
  // temporary password is shown only once. The hook acts once per result, so coming back to this page does not redirect again.
  useSuccessToast(state, (done) => ({
    message: `${done.fullName} was registered as ${done.employeeNo}.`,
    next: done.temporaryPassword || done.loginProblem ? undefined : `/admin/employees/${done.employeeId}`,
  }))
  const errors = state && !state.ok ? state.fieldErrors : undefined
  const values = state && !state.ok ? state.values : undefined
  const [createLogin, setCreateLogin] = useState(true)
  // The username starts as the first name plus the number the employee will most likely get, and follows the first name until it is edited by hand.
  const [firstName, setFirstName] = useState("")
  const [typedUsername, setTypedUsername] = useState<string | null>(null)
  const suggested = suggestUsername(firstName || "name", String(nextNumber))
  const username = typedUsername ?? values?.username ?? suggested

  if (state?.ok) {
    const done = state.data
    return (
      <div className="max-w-2xl space-y-5">
        <div className="rounded-md border bg-muted/40 p-4 text-sm">
          <p className="font-medium">
            {done.fullName} is registered as {done.employeeNo}.
          </p>
          <p className="text-muted-foreground">
            {done.username ? "A login was created." : done.loginProblem ?? "No login was created. They cannot sign in."}
          </p>
        </div>
        {done.username && done.temporaryPassword ? (
          <TemporaryPasswordBox username={done.username} password={done.temporaryPassword} />
        ) : null}
        <div className="flex flex-wrap gap-2">
          <Button asChild><Link href={`/admin/employees/${done.employeeId}`}><Eye /> View details</Link></Button>
          <Button type="button" variant="outline" onClick={onAnother}><UserPlus /> Register another employee</Button>
        </div>
      </div>
    )
  }

  return (
    <form ref={formRef}
      action={action} className="max-w-2xl space-y-6" noValidate
      onChange={(event) => { const field = event.target as unknown as HTMLInputElement; if (field.name === "firstName") setFirstName(field.value) }}
    >
      <SectionCard title="Employee" icon={UserRound}>
        <EmployeeFields errors={errors} values={values} />
      </SectionCard>

      <SectionCard title="Login" icon={KeyRound}>
        <div className="flex items-start gap-3">
          <Checkbox
            id="createLogin" name="createLogin" checked={createLogin}
            onCheckedChange={(checked) => setCreateLogin(checked === true)}
          />
          <div className="space-y-1">
            <label htmlFor="createLogin" className="text-sm font-medium">Create a login for this employee</label>
            <p className="text-sm text-muted-foreground">
              Uncheck it for office staff who only need a record and will not sign in.
            </p>
          </div>
        </div>

        {createLogin ? (
          <FieldGroup>
            <div className="grid gap-5 sm:grid-cols-2">
              <div className="space-y-2">
                <label htmlFor="username" className="flex w-fit gap-2 text-sm leading-snug font-semibold text-primary">Username<span className="text-destructive"> *</span></label>
                <input
                  id="username" name="username" value={username} onChange={(event) => setTypedUsername(event.target.value)}
                  aria-invalid={Boolean(errors?.username)} autoComplete="off" spellCheck={false}
                  className="flex h-10 w-full rounded-md border border-input bg-transparent px-3 py-1 text-base shadow-xs outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 aria-invalid:border-destructive md:text-sm"
                />
                <p className="text-sm text-muted-foreground">Suggested from the first name and employee number. You can change it. It cannot be changed later.</p>
                {errors?.username ? <p role="alert" className="text-sm text-destructive">{errors.username[0]}</p> : null}
              </div>
              <Field data-invalid={Boolean(errors?.role)}>
                <FieldLabel htmlFor="role">Role<span className="text-destructive"> *</span></FieldLabel>
                <SelectField
                  id="role" name="role" defaultValue={values?.role ?? ""} invalid={Boolean(errors?.role)}
                  placeholder="Choose a role"
                  options={ROLE_VALUES.map((role) => ({ value: role, label: ROLE_LABELS[role], description: ROLE_HELP[role] }))}
                />
                <FieldError errors={errors?.role?.map((message) => ({ message }))} />
              </Field>
            </div>
            <p className="text-sm text-muted-foreground">
              A temporary password is generated and shown once after you save. The employee must
              choose their own when they first sign in.
            </p>
          </FieldGroup>
        ) : null}
      </SectionCard>

      {state && !state.ok && !errors ? (
        <p role="alert" className="text-sm text-destructive">{state.error}</p>
      ) : null}

      <div className="flex gap-2">
        <Button type="submit" disabled={pending}>
          {pending ? <Spinner /> : null}
          {pending ? "Saving…" : "Register employee"}
        </Button>
        <Button asChild variant="outline"><Link href="/admin/employees">Cancel</Link></Button>
      </div>
    </form>
  )
}

/** Registration: employee details + optional login in one form. Remounts to start a new one. */
export function RegisterEmployeeForm({ nextNumber }: { nextNumber: number }) {
  const [formKey, setFormKey] = useState(0)
  return <RegisterEmployeeFormInner key={formKey} nextNumber={nextNumber + formKey} onAnother={() => setFormKey((k) => k + 1)} />
}

/* ---------------------------------------------------------------------- edit */

export function EditEmployeeForm({ employee, cancelHref }: { employee: EmployeeDetails; cancelHref: string }) {
  const [state, action, pending] = useActionState(updateEmployee, null)
  const formRef = useFocusFirstError(state)
  useSuccessToast(state, (saved) => saved)
  const round = useResultKey(state)
  const errors = state && !state.ok ? state.fieldErrors : undefined
  const typed = state && !state.ok ? state.values : undefined
  const values: Record<string, string> = typed ?? {
    firstName: employee.firstName, lastName: employee.lastName, jobTitle: employee.jobTitle,
    phone: employee.phone, email: employee.email,
    accountType: employee.accountType,
  }
  const isActive = typed ? typed.isActive === "on" : employee.isActive

  return (
    <form ref={formRef} action={action} className="max-w-2xl space-y-6" noValidate>
      <input type="hidden" name="id" value={employee.id} />
      <SectionCard title={`Employee ${employee.employeeNo}`} icon={UserRound}>
        <EmployeeFields errors={errors} values={values} />
      </SectionCard>

      <SectionCard title="Status" icon={CircleCheck}>
        <div className="flex items-center gap-3">
          <Switch key={round} id="isActive" name="isActive" defaultChecked={isActive} />
          <label htmlFor="isActive" className="text-sm font-medium">Active</label>
        </div>
        <p className="text-sm text-muted-foreground">
          Switching an employee off also switches off their login
          {employee.username ? ` (${employee.username})` : ""}. Switch the login back on under Users &amp; roles.
        </p>
      </SectionCard>

      {state && !state.ok && !errors ? (
        <p role="alert" className="text-sm text-destructive">{state.error}</p>
      ) : null}

      <div className="flex gap-2">
        <Button type="submit" disabled={pending}>
          {pending ? <Spinner /> : null}
          {pending ? "Saving…" : "Save changes"}
        </Button>
        <Button asChild variant="outline"><Link href={cancelHref}>Cancel</Link></Button>
      </div>
    </form>
  )
}

/* --------------------------------------------------------------- add a login */

/** Username and role for a new login, shared by the edit page and the Login requests window. */
export function LoginFields({ errors, values, idPrefix, suggestedUsername, roles = ROLE_VALUES, askEmail = false }: { errors: Errors; values: Values; idPrefix: string; suggestedUsername: string; roles?: readonly AppRole[]; askEmail?: boolean }) {
  return (
    <div className="grid gap-5 sm:grid-cols-2">
      <FieldText
        name="username" label="Username" errors={errors} defaultValue={values?.username ?? suggestedUsername} required
        description="Suggested from the first name and employee number. You can change it. It cannot be changed later."
      />
      <Field data-invalid={Boolean(errors?.role)}>
        <FieldLabel htmlFor={`${idPrefix}Role`}>Role<span className="text-destructive"> *</span></FieldLabel>
        <SelectField
          id={`${idPrefix}Role`} name="role" defaultValue={values?.role ?? (roles.length === 1 ? roles[0] : "")} invalid={Boolean(errors?.role)}
          placeholder="Choose a role"
          options={roles.map((role) => ({ value: role, label: ROLE_LABELS[role], description: ROLE_HELP[role] }))}
        />
        <FieldError errors={errors?.role?.map((message) => ({ message }))} />
      </Field>
      {askEmail ? (
        <div className="sm:col-span-2">
          <FieldText
            name="email" label="Email" type="email" autoComplete="email" errors={errors} defaultValue={values?.email ?? ""}
            description="This employee has no email yet. Add one so a password reset link can reach them. Optional."
          />
        </div>
      ) : null}
    </div>
  )
}

/**
 * The Login section of the edit page. It is its own form (the edit form has its own Save) and it
 * keeps showing the one-time password after the page refreshes, even though the employee now has a login.
 */
export type LoginTarget = { id: string; firstName: string; lastName: string; isActive: boolean; username: string | null; email: string; suggestedUsername: string }

export function EmployeeLoginSection({ employee, roles }: { employee: LoginTarget; roles?: readonly AppRole[] }) {
  const [state, action, pending] = useActionState(addEmployeeLogin, null)
  const formRef = useFocusFirstError(state)
  useSuccessToast(state, () => ({ message: `A login was created for ${employee.firstName} ${employee.lastName}.` }))
  const errors = state && !state.ok ? state.fieldErrors : undefined
  const values = state && !state.ok ? state.values : undefined

  if (state?.ok) {
    return (
      <SectionCard title="Login" icon={KeyRound}>
        <p className="text-sm text-muted-foreground">
          The login was created. They must choose their own password when they first sign in.
        </p>
        <TemporaryPasswordBox username={state.data.username} password={state.data.temporaryPassword} />
      </SectionCard>
    )
  }

  if (employee.username) {
    return (
      <SectionCard title="Login" icon={KeyRound}>
        <p className="text-sm">Signs in as <span className="font-medium">{employee.username}</span>.</p>
        <p className="text-sm text-muted-foreground">
          Change the role, switch the login off or reset the password under <Link href="/admin/users" className="underline underline-offset-4">Users &amp; roles</Link>.
        </p>
      </SectionCard>
    )
  }

  return (
    <form ref={formRef} action={action} noValidate>
      <input type="hidden" name="employeeId" value={employee.id} />
      <SectionCard title="Login" icon={KeyRound}>
        <p className="text-sm text-muted-foreground">
          {employee.isActive
            ? "This employee has no login, so they cannot sign in. Add one below."
            : "This employee has no login and is switched off. Switch them on and save before adding a login."}
        </p>
        {employee.isActive ? (
          <FieldGroup>
            <LoginFields errors={errors} values={values} idPrefix="login" suggestedUsername={employee.suggestedUsername} roles={roles} askEmail={!employee.email.trim()} />
            <p className="text-sm text-muted-foreground">
              A temporary password is generated and shown once. The employee must choose their own when they first sign in.
            </p>
            {state && !state.ok && !errors ? (
              <p role="alert" className="text-sm text-destructive">{state.error}</p>
            ) : null}
            <div>
              <Button type="submit" disabled={pending}>
                {pending ? <Spinner /> : <KeyRound />}
                {pending ? "Creating…" : "Create login"}
              </Button>
            </div>
          </FieldGroup>
        ) : null}
      </SectionCard>
    </form>
  )
}
