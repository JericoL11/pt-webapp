"use client"

import { ChevronDown, Download } from "lucide-react"
import { useState } from "react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { Spinner } from "@/components/ui/spinner"
import type { ExportReport, ReportPeriod } from "../reports.schema"

/**
 * The one download control of the Reports page. The big button downloads, as Excel, the report that is on screen (one click, the same months and, on
 * Collectibles, the same aging group the page shows). The small arrow offers the one download that is not a single report: every report in one workbook
 * (one sheet each). A report has no other Excel button. The file is fetched by the page, not by a plain link, so the button can show a spinner until
 * the workbook is ready and say so when it cannot be made.
 */
export function ExportMenu({ report, period, periodText, aging }: { report: ExportReport; period: ReportPeriod; periodText: string; aging?: string }) {
  const href = (r: ExportReport, extra = "") => `/reports/export/${r}?from=${period.from}&to=${period.to}${extra}`
  const [busy, setBusy] = useState(false)

  async function download(url: string) {
    setBusy(true)
    try {
      await saveFile(url)
    } catch {
      toast.error("The Excel file could not be downloaded. Try again.")
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="inline-flex">
      <Button variant="secondary" size="sm" className="rounded-r-none" disabled={busy} aria-busy={busy} onClick={() => download(href(report, aging ? `&aging=${aging}` : ""))}>
        {busy ? <Spinner /> : <Download />}
        {busy ? "Preparing…" : "Download Excel"}
      </Button>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="secondary" size="icon-sm" aria-label="More downloads" disabled={busy} className="rounded-l-none border-l border-border">
            <ChevronDown />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-72">
          <DropdownMenuItem className="flex-col items-start gap-0" onSelect={() => download(href("all"))}>
            <span className="font-medium">Everything in one file</span>
            <span className="text-xs text-muted-foreground">Every report, one sheet each ({periodText})</span>
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  )
}

/** Fetches the workbook and hands it to the browser as a download. Throws when the answer is not an Excel file. */
async function saveFile(url: string) {
  const response = await fetch(url)
  // A session that ended is sent to the sign-in page, which answers 200: follow it rather than saving that page as a file.
  if (response.redirected) return window.location.assign(response.url)
  const name = /filename="([^"]+)"/.exec(response.headers.get("content-disposition") ?? "")?.[1]
  if (!response.ok || !name) throw new Error("Not a file")

  const link = document.createElement("a")
  link.href = URL.createObjectURL(await response.blob())
  link.download = name
  link.click()
  // Later, not at once: some browsers read the file after the click has returned.
  setTimeout(() => URL.revokeObjectURL(link.href), 60_000)
}
