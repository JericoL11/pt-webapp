"use client"

import { useState, type ReactNode } from "react"
import { CheckIcon, ChevronsUpDownIcon } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { cn } from "@/lib/utils"

/** The row under the pointer or the keyboard: a light brand tint, so it is easy to see which one Enter will pick. */
const HIGHLIGHT = "data-selected:bg-primary/10 data-selected:text-primary data-selected:*:[svg]:text-primary"

export type SearchSelectOption = {
  value: string
  label: string
  description?: string
  /** A small icon shown before the label, for example `VipStar`. Words that describe it go in `keywords` so a search finds them. */
  icon?: ReactNode
  /** Extra words the search matches (for example "VIP"), not shown. */
  keywords?: string
}

/**
 * A searchable dropdown for choosing ONE item from a long list (customers, vehicles): shadcn Popover + Command with a search
 * box that matches the label and the helper text. The same look as `MultiSelectField`, but it closes after a choice.
 * Posts the chosen value under `name` (an empty string when nothing is chosen). Controlled: the parent keeps `value`.
 * Use `SelectField` for short lists and `ComboboxField` when a custom name must be typeable.
 */
export function SearchSelectField({
  id, name, value, onValueChange, options, placeholder = "Choose…", emptyLabel, emptyText = "No match.", invalid, disabled, className,
}: {
  id?: string
  name: string
  value: string
  onValueChange: (value: string) => void
  options: SearchSelectOption[]
  placeholder?: string
  /** Adds a first entry such as "No vehicle chosen" that clears the choice. */
  emptyLabel?: string
  emptyText?: string
  invalid?: boolean
  disabled?: boolean
  className?: string
}) {
  const [open, setOpen] = useState(false)
  const selected = options.find((o) => o.value === value)

  function pick(next: string) {
    onValueChange(next)
    setOpen(false)
  }

  return (
    <>
      <input type="hidden" name={name} value={selected ? value : ""} />
      <Popover open={open} onOpenChange={setOpen} modal>
        <PopoverTrigger asChild>
          <Button
            id={id} type="button" variant="outline" role="combobox" aria-expanded={open} aria-invalid={invalid} disabled={disabled}
            className={cn("w-full justify-between font-normal", className)}
          >
            <span className={cn("flex min-w-0 items-center gap-1.5", !selected && "text-muted-foreground")}>
              {selected?.icon}
              <span className="truncate">{selected ? selected.label : placeholder}</span>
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
                {emptyLabel ? (
                  <CommandItem value={emptyLabel} onSelect={() => pick("")} className={cn("min-h-10 text-muted-foreground", HIGHLIGHT)}>
                    {emptyLabel}
                    <CheckIcon className={cn("ml-auto", !selected ? "opacity-100" : "opacity-0")} aria-hidden />
                  </CommandItem>
                ) : null}
                {options.map((option) => (
                  <CommandItem key={option.value} value={`${option.label} ${option.description ?? ""} ${option.keywords ?? ""}`} onSelect={() => pick(option.value)} className={cn("min-h-10", HIGHLIGHT, option.value === value && "font-medium")}>
                    <span className="flex min-w-0 flex-col">
                      <span className="flex items-center gap-1.5">{option.icon}{option.label}</span>
                      {option.description ? <span className="text-xs text-muted-foreground">{option.description}</span> : null}
                    </span>
                    <CheckIcon className={cn("ml-auto", option.value === value ? "opacity-100" : "opacity-0")} aria-hidden />
                  </CommandItem>
                ))}
              </CommandGroup>
            </CommandList>
          </Command>
        </PopoverContent>
      </Popover>
    </>
  )
}
