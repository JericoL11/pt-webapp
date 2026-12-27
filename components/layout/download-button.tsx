"use client"

import { Download } from "lucide-react"
import { useState } from "react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Spinner } from "@/components/ui/spinner"
import { saveFile } from "@/lib/excel/save-file"

/** "Download Excel" for one file: a spinner and "Preparing…" until it is ready, a toast when it cannot be made. */
export function DownloadButton({ href }: { href: string }) {
  const [busy, setBusy] = useState(false)
  async function download() {
    setBusy(true)
    try {
      await saveFile(href)
    } catch {
      toast.error("The Excel file could not be downloaded. Try again.")
    } finally {
      setBusy(false)
    }
  }
  return (
    <Button variant="secondary" disabled={busy} aria-busy={busy} onClick={download}>
      {busy ? <Spinner /> : <Download />}
      {busy ? "Preparing…" : "Download Excel"}
    </Button>
  )
}
