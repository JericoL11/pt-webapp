"use client"

import { useState } from "react"
import { Check, Copy } from "lucide-react"
import { Button } from "@/components/ui/button"

/** Shows a temporary password once, with a copy button. The password is never stored. */
export function TemporaryPasswordBox({ username, password }: { username: string; password: string }) {
  const [copied, setCopied] = useState(false)

  async function copy() {
    await navigator.clipboard.writeText(password)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  return (
    <div className="space-y-3 rounded-md border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950">
      <p className="font-medium">Give these sign-in details to the employee now.</p>
      <dl className="grid grid-cols-[6rem_1fr] gap-y-1">
        <dt className="text-amber-900/70">Username</dt>
        <dd className="font-mono font-medium">{username}</dd>
        <dt className="text-amber-900/70">Password</dt>
        <dd className="font-mono font-medium tracking-wide">{password}</dd>
      </dl>
      <div className="flex flex-wrap items-center gap-3">
        <Button type="button" size="sm" variant="outline" onClick={copy}>
          {copied ? <Check /> : <Copy />}
          {copied ? "Copied" : "Copy password"}
        </Button>
        <p className="text-xs text-amber-900/80">
          It is shown only once and is not saved. They must choose their own password when they sign in.
        </p>
      </div>
    </div>
  )
}
