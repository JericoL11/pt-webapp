"use client"

import { useState } from "react"
import { format, parseISO } from "date-fns"
import { CalendarIcon, XIcon } from "lucide-react"
import { IconTooltip } from "@/components/layout/icon-tooltip"
import { Button } from "@/components/ui/button"
import { Calendar } from "@/components/ui/calendar"
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { cn } from "@/lib/utils"

/**
 * shadcn date picker (Popover + Calendar). Shows "Dec 21, 2026" and posts an ISO date (2026-12-21) under `name`, an
 * empty string when no date is chosen. `defaultValue` is an ISO date. An X inside the field clears it.
 */
export function DateField({
  name, label, errors, defaultValue, description, required, onValueChange,
}: {
  name: string
  label: string
  errors?: Record<string, string[]>
  defaultValue?: string
  description?: string
  required?: boolean
  /** Called with the ISO date (or an empty string when cleared) each time the choice changes. */
  onValueChange?: (iso: string) => void
}) {
  const [date, setDate] = useState<Date | undefined>(defaultValue ? parseISO(defaultValue) : undefined)
  const [open, setOpen] = useState(false)

  return (
    <Field data-invalid={Boolean(errors?.[name])}>
      <FieldLabel htmlFor={`${name}-trigger`}>{label}{required ? <span className="text-destructive"> *</span> : null}</FieldLabel>
      <input type="hidden" name={name} value={date ? format(date, "yyyy-MM-dd") : ""} />
      <div className="relative">
        <Popover open={open} onOpenChange={setOpen} modal>
          <PopoverTrigger asChild>
            <Button
              id={`${name}-trigger`} type="button" variant="outline" aria-invalid={Boolean(errors?.[name])}
              className={cn("w-full justify-between font-normal", date && "pr-16")}
            >
              <span className={cn("truncate", !date && "text-muted-foreground")}>{date ? format(date, "MMM d, yyyy") : "Pick a date"}</span>
              <CalendarIcon className="opacity-50" />
            </Button>
          </PopoverTrigger>
          <PopoverContent align="start" className="w-auto p-0">
            <Calendar
              mode="single" selected={date} defaultMonth={date} captionLayout="dropdown"
              onSelect={(next) => { setDate(next); setOpen(false); onValueChange?.(next ? format(next, "yyyy-MM-dd") : "") }}
            />
          </PopoverContent>
        </Popover>
        {date ? (
          <IconTooltip label="Clear date">
            <Button
              type="button" variant="ghost" size="icon-sm" aria-label="Clear date"
              className="absolute top-1/2 right-8 -translate-y-1/2 text-muted-foreground"
              onClick={() => { setDate(undefined); onValueChange?.("") }}
            >
              <XIcon />
            </Button>
          </IconTooltip>
        ) : null}
      </div>
      {description ? <FieldDescription>{description}</FieldDescription> : null}
      <FieldError errors={errors?.[name]?.map((message) => ({ message }))} />
    </Field>
  )
}
