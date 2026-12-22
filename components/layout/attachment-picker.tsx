"use client"

import { useRef, useState } from "react"
import { Paperclip } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Spinner } from "@/components/ui/spinner"
import { prepareFile, type PreparedFile } from "@/lib/attachments"

/**
 * Chooses photos or PDFs and gets them ready to upload: each photo is shrunk in the browser first (see `prepareFile`).
 * On a phone the file chooser offers the camera. It only prepares files; the parent decides what to do with them
 * (queue them until the person presses Save, on a form or on a details page). Problems are shown under the button.
 */
export function AttachmentPicker({
  onPrepared, remaining, disabled, label = "Add photo or file",
}: {
  onPrepared: (files: PreparedFile[]) => void
  /** How many more files fit (the limit minus what is already there). */
  remaining: number
  disabled?: boolean
  label?: string
}) {
  const input = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const [problems, setProblems] = useState<string[]>([])

  async function onChange(list: FileList | null) {
    const chosen = Array.from(list ?? [])
    if (input.current) input.current.value = ""
    if (chosen.length === 0) return

    setBusy(true)
    const found: string[] = []
    const ready: PreparedFile[] = []
    const take = chosen.slice(0, Math.max(0, remaining))
    if (chosen.length > take.length) found.push(`Only ${remaining} more ${remaining === 1 ? "file fits" : "files fit"}. The rest were skipped.`)
    for (const file of take) {
      try {
        ready.push(await prepareFile(file))
      } catch (error) {
        found.push(error instanceof Error ? error.message : `${file.name} could not be used.`)
      }
    }
    setProblems(found)
    setBusy(false)
    if (ready.length) onPrepared(ready)
  }

  return (
    <div className="space-y-2">
      <input
        ref={input} type="file" multiple accept="image/*,application/pdf" className="sr-only" tabIndex={-1} aria-hidden
        onChange={(event) => void onChange(event.target.files)}
      />
      <Button type="button" variant="outline" disabled={disabled || busy || remaining <= 0} onClick={() => input.current?.click()}>
        {busy ? <Spinner /> : <Paperclip />}
        {busy ? "Preparing…" : label}
      </Button>
      {remaining <= 0 ? <p className="text-sm text-muted-foreground">The limit of 5 files is reached.</p> : null}
      {problems.length ? (
        <ul role="alert" className="space-y-1 text-sm text-destructive">
          {problems.map((message) => <li key={message}>{message}</li>)}
        </ul>
      ) : null}
    </div>
  )
}
