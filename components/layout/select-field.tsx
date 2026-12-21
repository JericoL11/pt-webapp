"use client"

import { useState } from "react"
import { Select as SelectPrimitive } from "radix-ui"
import { CheckIcon } from "lucide-react"
import { Select, SelectContent, SelectTrigger, SelectValue } from "@/components/ui/select"
import { cn } from "@/lib/utils"

export type SelectOption = { value: string; label: string; description?: string }

/** Radix items cannot have an empty value, so the "All …" entry uses this stand-in and submits "". */
const ALL = "__all__"

type Props = {
  options: SelectOption[]
  /** Name of the form field. The chosen value is posted through a hidden input. */
  name?: string
  id?: string
  defaultValue?: string
  /** Controlled use (dialogs): pass value and onValueChange instead of defaultValue. */
  value?: string
  onValueChange?: (value: string) => void
  placeholder?: string
  /** Adds a first entry such as "All roles" that clears the choice (submits an empty value). */
  emptyLabel?: string
  className?: string
  invalid?: boolean
  "aria-label"?: string
}

/**
 * The app's dropdown: shadcn Select (Radix) with a styled list, check mark, keyboard search and
 * optional helper text under each choice. Works inside plain GET filter forms and Server Action
 * forms because it posts its value through a hidden input.
 */
export function SelectField({
  options, name, id, defaultValue = "", value, onValueChange, placeholder = "Choose…", emptyLabel,
  className, invalid, "aria-label": ariaLabel,
}: Props) {
  const [inner, setInner] = useState(defaultValue)
  const current = value ?? inner

  function change(next: string) {
    const real = next === ALL ? "" : next
    setInner(real)
    onValueChange?.(real)
  }

  // Show the chosen label from the first paint (Radix only fills it in after hydration).
  const selected = current === "" ? (emptyLabel ? { label: emptyLabel } : undefined) : options.find((o) => o.value === current)

  return (
    <>
      {name ? <input type="hidden" name={name} value={current} /> : null}
      <Select value={current === "" && emptyLabel ? ALL : current} onValueChange={change}>
        <SelectTrigger id={id} aria-label={ariaLabel} aria-invalid={invalid} className={cn("w-full", className)}>
          <SelectValue placeholder={placeholder}>{selected?.label}</SelectValue>
        </SelectTrigger>
        <SelectContent position="popper" sideOffset={4} className="min-w-(--radix-select-trigger-width)">
          {emptyLabel ? <Item value={ALL} label={emptyLabel} muted /> : null}
          {options.map((option) => (
            <Item key={option.value} value={option.value} label={option.label} description={option.description} />
          ))}
        </SelectContent>
      </Select>
    </>
  )
}

function Item({ value, label, description, muted }: { value: string; label: string; description?: string; muted?: boolean }) {
  return (
    <SelectPrimitive.Item
      value={value}
      className="relative flex w-full cursor-default items-start gap-2 rounded-md py-1.5 pr-8 pl-2 text-sm outline-hidden select-none focus:bg-accent focus:text-accent-foreground data-disabled:pointer-events-none data-disabled:opacity-50"
    >
      <span className="flex min-w-0 flex-col">
        <SelectPrimitive.ItemText>
          <span className={cn(muted && "text-muted-foreground")}>{label}</span>
        </SelectPrimitive.ItemText>
        {description ? <span className="text-xs text-muted-foreground">{description}</span> : null}
      </span>
      <span className="pointer-events-none absolute top-2 right-2 flex size-4 items-center justify-center">
        <SelectPrimitive.ItemIndicator>
          <CheckIcon className="size-4" />
        </SelectPrimitive.ItemIndicator>
      </span>
    </SelectPrimitive.Item>
  )
}
