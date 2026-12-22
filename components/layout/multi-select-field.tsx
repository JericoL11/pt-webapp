"use client"

import { useState } from "react"
import { CheckIcon, ChevronsUpDownIcon, XIcon } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command"
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { cn } from "@/lib/utils"

/** The row under the pointer or the keyboard: a light brand tint, so it is easy to see which one Enter will pick. */
const HIGHLIGHT = "data-selected:bg-primary/10 data-selected:text-primary data-selected:*:[svg]:text-primary"

export type MultiSelectOption = { value: string; label: string; description?: string }

/**
 * A searchable multi-select (shadcn Popover + Command), like Select2: the chosen items show as removable chips, the list
 * has a search box and stays open while you tick more. Posts one hidden input per chosen value under `name`
 * (read them with `formData.getAll(name)`). The chosen values live in state, so they survive a failed submit.
 */
export function MultiSelectField({
  name, label, options, defaultValue = [], errors, description, placeholder = "Choose…", emptyText = "No match.",
}: {
  name: string
  label: string
  options: MultiSelectOption[]
  defaultValue?: string[]
  errors?: Record<string, string[]>
  description?: string
  placeholder?: string
  emptyText?: string
}) {
  const [chosen, setChosen] = useState<string[]>(defaultValue)
  const [open, setOpen] = useState(false)
  const byValue = new Map(options.map((o) => [o.value, o]))
  const selected = chosen.filter((v) => byValue.has(v))

  const toggle = (value: string) => setChosen((prev) => (prev.includes(value) ? prev.filter((v) => v !== value) : [...prev, value]))

  return (
    <Field data-invalid={Boolean(errors?.[name])}>
      <FieldLabel htmlFor={`${name}-trigger`}>{label}</FieldLabel>
      {selected.map((value) => <input key={value} type="hidden" name={name} value={value} />)}
      <Popover open={open} onOpenChange={setOpen} modal>
        <PopoverTrigger asChild>
          <Button
            id={`${name}-trigger`} type="button" variant="outline" role="combobox" aria-expanded={open}
            aria-invalid={Boolean(errors?.[name])} className="w-full justify-between font-normal"
          >
            <span className={cn("truncate", selected.length === 0 && "text-muted-foreground")}>
              {selected.length === 0 ? placeholder : `${selected.length} chosen`}
            </span>
            <ChevronsUpDownIcon className="opacity-50" aria-hidden />
          </Button>
        </PopoverTrigger>
        <PopoverContent align="start" className="w-(--radix-popover-trigger-width) p-0">
          <Command>
            <CommandInput placeholder="Search…" />
            <CommandList>
              <CommandEmpty>{emptyText}</CommandEmpty>
              <CommandGroup>
                {options.map((option) => {
                  const on = chosen.includes(option.value)
                  return (
                    <CommandItem
                      key={option.value} value={`${option.label} ${option.description ?? ""}`} onSelect={() => toggle(option.value)}
                      className={cn("min-h-10", HIGHLIGHT, on && "font-medium")} aria-selected={on}
                    >
                      <span className="flex min-w-0 flex-col">
                        <span>{option.label}</span>
                        {option.description ? <span className="font-mono text-xs text-muted-foreground">{option.description}</span> : null}
                      </span>
                      <CheckIcon className={cn("ml-auto", on ? "opacity-100" : "opacity-0")} aria-hidden />
                    </CommandItem>
                  )
                })}
              </CommandGroup>
            </CommandList>
          </Command>
        </PopoverContent>
      </Popover>
      {selected.length ? (
        <ul className="flex flex-wrap gap-2" aria-label={`${label}, chosen`}>
          {selected.map((value) => (
            <li key={value}>
              <Badge variant="secondary" className="h-10 gap-0 pr-0 pl-3 text-sm font-normal">
                {byValue.get(value)?.label}
                <button
                  type="button" onClick={() => toggle(value)} aria-label={`Remove ${byValue.get(value)?.label}`}
                  className="inline-flex size-10 items-center justify-center rounded-sm hover:bg-background/60 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
                >
                  <XIcon className="size-3.5" aria-hidden />
                </button>
              </Badge>
            </li>
          ))}
        </ul>
      ) : null}
      {description ? <FieldDescription>{description}</FieldDescription> : null}
      <FieldError errors={errors?.[name]?.map((message) => ({ message }))} />
    </Field>
  )
}
