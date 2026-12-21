import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"

type Errors = Record<string, string[]> | undefined

/** A labelled text input with its helper text and field error, for forms using useActionState. */
export function FieldText({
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
