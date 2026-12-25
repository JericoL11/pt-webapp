"use client"

import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"

type Errors = Record<string, string[]> | undefined

/** Keeps only what a number box may hold: digits, plus one decimal point with two decimals for money. Typing and pasting both pass here. */
function numbersOnly(value: string, mode: "decimal" | "numeric", maxDigits?: number): string {
  if (mode === "numeric") {
    const digits = value.replace(/\D/g, "")
    return maxDigits ? digits.slice(0, maxDigits) : digits
  }
  const cleaned = value.replace(/[^\d.]/g, "")
  const dot = cleaned.indexOf(".")
  if (dot === -1) return cleaned
  return cleaned.slice(0, dot + 1) + cleaned.slice(dot + 1).replace(/\./g, "").slice(0, 2)
}

/** A labelled text input with its helper text and field error, for forms using useActionState. */
export function FieldText({
  name, label, errors, defaultValue, type = "text", autoComplete, description, required, inputMode, maxDigits, onValueChange,
}: {
  name: string; label: string; errors: Errors; defaultValue?: string; type?: string
  autoComplete?: string; description?: string; required?: boolean
  /** "decimal" for money, "numeric" for counts: phones show the number keyboard, and the box accepts only numbers (typed or pasted). */
  inputMode?: "decimal" | "numeric" | "tel" | "email" | "text"
  /** With inputMode "numeric": the most digits the box keeps (a phone number: 11). Applied after spaces and dashes are removed, so a pasted "0917 123 4567" still fits. */
  maxDigits?: number
  /** Told the box's value as it is typed, for a figure the form works out live. */
  onValueChange?: (value: string) => void
}) {
  return (
    <Field data-invalid={Boolean(errors?.[name])}>
      <FieldLabel htmlFor={name}>{label}{required ? <span className="text-destructive"> *</span> : null}</FieldLabel>
      <Input id={name} name={name} type={type} autoComplete={autoComplete ?? "off"} inputMode={inputMode} defaultValue={defaultValue} aria-invalid={Boolean(errors?.[name])}
        onInput={inputMode === "decimal" || inputMode === "numeric" || onValueChange ? (e) => {
          if (inputMode === "decimal" || inputMode === "numeric") {
            const clean = numbersOnly(e.currentTarget.value, inputMode, maxDigits)
            if (clean !== e.currentTarget.value) e.currentTarget.value = clean
          }
          onValueChange?.(e.currentTarget.value)
        } : undefined}
      />
      {description ? <FieldDescription>{description}</FieldDescription> : null}
      <FieldError errors={errors?.[name]?.map((message) => ({ message }))} />
    </Field>
  )
}

/** A labelled multi-line input with its helper text and field error, for forms using useActionState. */
export function FieldTextarea({
  name, label, errors, defaultValue, description, rows = 3,
}: {
  name: string; label: string; errors: Errors; defaultValue?: string; description?: string; rows?: number
}) {
  return (
    <Field data-invalid={Boolean(errors?.[name])}>
      <FieldLabel htmlFor={name}>{label}</FieldLabel>
      <Textarea id={name} name={name} rows={rows} defaultValue={defaultValue} aria-invalid={Boolean(errors?.[name])} />
      {description ? <FieldDescription>{description}</FieldDescription> : null}
      <FieldError errors={errors?.[name]?.map((message) => ({ message }))} />
    </Field>
  )
}
