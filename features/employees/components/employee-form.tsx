"use client"

import Link from "next/link"
import { useActionState, useState } from "react"
import { UserPlus } from "lucide-react"
import { SelectField } from "@/components/layout/select-field"
import { TemporaryPasswordBox } from "@/components/layout/temporary-password-box"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Spinner } from "@/components/ui/spinner"
import { Switch } from "@/components/ui/switch"
import { registerEmployee, updateEmployee } from "@/features/employees/employees.actions"
import type { EmployeeDetails } from "@/features/employees/employees.queries"
import { ROLE_HELP, ROLE_LABELS, ROLE_VALUES } from "@/lib/auth/roles"

type Errors = Record<string, string[]> | undefined
type Values = Record<string, string> | undefined

function FieldText({
  name, label, errors, defaultValue, type = "text", autoComplete, description, required,
}: {
  name: string; label: string; errors: Errors; defaultValue?: string; type?: string
  autoComplete?: string; description?: string; required?: boolean
}) {
  return (
    <Field data-invalid={Boolean(errors?.[name])}>
      <FieldLabel htmlFor={name}>{label}{required ? <span className="text-destructive"> *</span> : null}</FieldLabel>
      <Input id={name} name={name} type={type} autoComplete={autoComplete ?? "off"} defaultValue={defaultValue} aria-invalid={Boolean(errors?.[name])} />
      {description ? <FieldDescription>{description}</FieldDescription> : null}
      <FieldError errors={errors?.[name]?.map((message) => ({ message }))} />
    </Field>
  )
}

/** The employee fields, shared by the registration and edit forms. */
function EmployeeFields({ errors, values }: { errors: Errors; values: Values }) {
  const v = (key: string) => values?.[key] ?? ""
  return (
    <FieldGroup>
      <div className="grid gap-5 sm:grid-cols-2">
        <FieldText name="firstName" label="First name" errors={errors} defaultValue={v("firstName")} required />
        <FieldText name="lastName" label="Last name" errors={errors} defaultValue={v("lastName")} required />
        <FieldText name="jobTitle" label="Job title" errors={errors} defaultValue={v("jobTitle")} />
        <FieldText name="hireDate" label="Hire date" type="date" errors={errors} defaultValue={v("hireDate")} />
        <FieldText name="phone" label="Phone" type="tel" autoComplete="tel" errors={errors} defaultValue={v("phone")} />
        <FieldText
          name="email" label="Email" type="email" autoComplete="email" errors={errors} defaultValue={v("email")}
          description="Used to send the password reset link. Each email can belong to one employee."
        />
        <FieldText
          name="dailyRate" label="Daily rate (PHP)" type="number" errors={errors} defaultValue={v("dailyRate")}
          description="Optional. Only Admin sees pay rates."
        />
      </div>
    </FieldGroup>
  )
}

/* ------------------------------------------------------------------ register */

function RegisterEmployeeFormInner({ onAnother }: { onAnother: () => void }) {
  const [state, action, pending] = useActionState(registerEmployee, null)
  const errors = state && !state.ok ? state.fieldErrors : undefined
  const values = state && !state.ok ? state.values : undefined
  const [createLogin, setCreateLogin] = useState(true)

  if (state?.ok) {
    const done = state.data
    return (
      <div className="max-w-2xl space-y-5">
        <div className="rounded-md border bg-muted/40 p-4 text-sm">
          <p className="font-medium">
            {done.fullName} is registered as {done.employeeNo}.
          </p>
          <p className="text-muted-foreground">
            {done.username ? "A login was created." : "No login was created. They cannot sign in."}
          </p>
        </div>
        {done.username && done.temporaryPassword ? (
          <TemporaryPasswordBox username={done.username} password={done.temporaryPassword} />
        ) : null}
        <div className="flex flex-wrap gap-2">
          <Button type="button" onClick={onAnother}><UserPlus /> Register another employee</Button>
          <Button asChild variant="outline"><Link href="/admin/employees">Back to employees</Link></Button>
        </div>
      </div>
    )
  }

  return (
    <form action={action} className="max-w-2xl space-y-8" noValidate>
      <section className="space-y-4">
        <h2 className="text-base font-semibold">Employee</h2>
        <EmployeeFields errors={errors} values={values} />
      </section>

      <section className="space-y-4">
        <h2 className="text-base font-semibold">Login</h2>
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
              <FieldText
                name="username" label="Username" errors={errors} defaultValue={values?.username ?? ""} required
                description="3 to 30 letters, numbers, dots, dashes or underscores. It cannot be changed later."
              />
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
      </section>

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
export function RegisterEmployeeForm() {
  const [formKey, setFormKey] = useState(0)
  return <RegisterEmployeeFormInner key={formKey} onAnother={() => setFormKey((k) => k + 1)} />
}

/* ---------------------------------------------------------------------- edit */

export function EditEmployeeForm({ employee }: { employee: EmployeeDetails }) {
  const [state, action, pending] = useActionState(updateEmployee, null)
  const errors = state && !state.ok ? state.fieldErrors : undefined
  const typed = state && !state.ok ? state.values : undefined
  const values: Record<string, string> = typed ?? {
    firstName: employee.firstName, lastName: employee.lastName, jobTitle: employee.jobTitle,
    hireDate: employee.hireDate, phone: employee.phone, email: employee.email, dailyRate: employee.dailyRate,
  }
  const isActive = typed ? typed.isActive === "on" : employee.isActive

  return (
    <form action={action} className="max-w-2xl space-y-8" noValidate>
      <input type="hidden" name="id" value={employee.id} />
      <section className="space-y-4">
        <h2 className="text-base font-semibold">Employee {employee.employeeNo}</h2>
        <EmployeeFields errors={errors} values={values} />
      </section>

      <section className="space-y-3">
        <h2 className="text-base font-semibold">Status</h2>
        <div className="flex items-center gap-3">
          <Switch id="isActive" name="isActive" defaultChecked={isActive} />
          <label htmlFor="isActive" className="text-sm font-medium">Active</label>
        </div>
        <p className="text-sm text-muted-foreground">
          Switching an employee off also switches off their login
          {employee.username ? ` (${employee.username})` : ""}. Switch the login back on under Users &amp; roles.
        </p>
      </section>

      {state && !state.ok && !errors ? (
        <p role="alert" className="text-sm text-destructive">{state.error}</p>
      ) : null}

      <div className="flex gap-2">
        <Button type="submit" disabled={pending}>
          {pending ? <Spinner /> : null}
          {pending ? "Saving…" : "Save changes"}
        </Button>
        <Button asChild variant="outline"><Link href="/admin/employees">Cancel</Link></Button>
      </div>
    </form>
  )
}
