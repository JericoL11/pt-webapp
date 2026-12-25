"use client"

import { useState, type ComponentProps } from "react"
import { Eye, EyeOff } from "lucide-react"
import { IconTooltip } from "@/components/layout/icon-tooltip"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { cn } from "@/lib/utils"

/** A password box with an eye button that shows or hides what was typed. It starts hidden. */
export function PasswordInput({
  className, skipEyeOnTab, ...props
}: Omit<ComponentProps<typeof Input>, "type"> & {
  /** Tab goes past the eye button (sign-in: Tab moves from the password to "Sign in"). It still works with a click or tap. */
  skipEyeOnTab?: boolean
}) {
  const [shown, setShown] = useState(false)
  const label = shown ? "Hide password" : "Show password"
  return (
    <div className="relative">
      <Input {...props} type={shown ? "text" : "password"} autoCapitalize="none" spellCheck={false} className={cn("pr-11", className)} />
      <IconTooltip label={label}>
        <Button
          type="button" variant="ghost" size="icon" aria-label={label} tabIndex={skipEyeOnTab ? -1 : undefined}
          className="absolute top-1/2 right-0 size-10 -translate-y-1/2 text-muted-foreground"
          onClick={() => setShown(!shown)}
        >
          {shown ? <EyeOff /> : <Eye />}
        </Button>
      </IconTooltip>
    </div>
  )
}
