"use client"

import { useState } from "react"
import { CheckIcon, ChevronsUpDownIcon } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command"
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { cn } from "@/lib/utils"

const OTHERS = "__others__"

/**
 * shadcn combobox (Popover + Command) with a search box and an "Others" entry that opens a text box for a name that is
 * not in the list. Posts one value under `name`: the chosen option, or the custom text. A saved value that is not in
 * the list opens as "Others" with the text filled in.
 */
export function ComboboxField({
  name, label, options, errors, defaultValue = "", description, required, othersLabel = "Others", othersPlaceholder = "Type the name", onValueChange,
}: {
  name: string
  label: string
  options: string[]
  errors?: Record<string, string[]>
  defaultValue?: string
  description?: string
  required?: boolean
  othersLabel?: string
  othersPlaceholder?: string
  /** Told the value as it is chosen or typed, for a form that keeps a list of rows. */
  onValueChange?: (value: string) => void
}) {
  const known = defaultValue === "" || options.includes(defaultValue)
  const [choice, setChoice] = useState(known ? defaultValue : OTHERS)
  const [custom, setCustom] = useState(known ? "" : defaultValue)
  const [open, setOpen] = useState(false)

  const isOthers = choice === OTHERS
  const shown = isOthers ? othersLabel : choice

  function pick(value: string) {
    setChoice(value)
    setOpen(false)
    onValueChange?.(value === OTHERS ? custom : value)
  }

  return (
    <Field data-invalid={Boolean(errors?.[name])}>
      <FieldLabel htmlFor={`${name}-trigger`}>{label}{required ? <span className="text-destructive"> *</span> : null}</FieldLabel>
      <input type="hidden" name={name} value={isOthers ? custom : choice} />
      <Popover open={open} onOpenChange={setOpen} modal>
        <PopoverTrigger asChild>
          <Button
            id={`${name}-trigger`} type="button" variant="outline" role="combobox" aria-expanded={open}
            aria-invalid={Boolean(errors?.[name])} className="w-full justify-between font-normal"
          >
            <span className={cn("truncate", !shown && "text-muted-foreground")}>{shown || "Choose…"}</span>
            <ChevronsUpDownIcon className="opacity-50" />
          </Button>
        </PopoverTrigger>
        <PopoverContent align="start" className="w-(--radix-popover-trigger-width) p-0">
          <Command>
            <CommandInput placeholder="Search…" />
            <CommandList>
              <CommandEmpty>No match. Pick Others to type a name.</CommandEmpty>
              <CommandGroup>
                {options.map((option) => (
                  <CommandItem key={option} value={option} onSelect={() => pick(option)} className="min-h-10">
                    {option}
                    <CheckIcon className={cn("ml-auto", choice === option ? "opacity-100" : "opacity-0")} />
                  </CommandItem>
                ))}
                {/* Always listed, so a name that matches nothing can still be typed. */}
                <CommandItem value={othersLabel} forceMount onSelect={() => pick(OTHERS)} className="min-h-10 text-muted-foreground">
                  {othersLabel}
                  <CheckIcon className={cn("ml-auto", isOthers ? "opacity-100" : "opacity-0")} />
                </CommandItem>
              </CommandGroup>
            </CommandList>
          </Command>
        </PopoverContent>
      </Popover>
      {isOthers ? (
        <Input
          value={custom} onChange={(e) => { setCustom(e.target.value); onValueChange?.(e.target.value) }} placeholder={othersPlaceholder}
          aria-label={`${label}, custom name`} autoComplete="off" aria-invalid={Boolean(errors?.[name])}
        />
      ) : null}
      {description ? <FieldDescription>{description}</FieldDescription> : null}
      <FieldError errors={errors?.[name]?.map((message) => ({ message }))} />
    </Field>
  )
}
