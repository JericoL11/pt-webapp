"use client"

import { CircleHelp } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"

/** A "?" beside a label that opens a short explanation on a click or tap (never on hover only). */
export function HelpInfo({ label, children }: { /** What it explains, for screen readers: "How overtime is worked out". */ label: string; children: React.ReactNode }) {
  return (
    <Popover>
      <PopoverTrigger asChild>
        {/* 40px to tap, without pushing the label's line apart. */}
        <Button type="button" variant="ghost" size="icon" className="-my-2.5 size-10 align-middle text-muted-foreground" aria-label={label}>
          <CircleHelp />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" className="p-4">{children}</PopoverContent>
    </Popover>
  )
}
