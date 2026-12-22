"use client"

import { ChevronDown, Download } from "lucide-react"
import { Button } from "@/components/ui/button"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import type { ExportReport, ReportPeriod } from "../reports.schema"

/**
 * The one download control of the Reports page. The big button downloads, as Excel, the report that is on screen (one click, the same months and, on
 * Collectibles, the same aging group the page shows). The small arrow offers the one download that is not a single report: every report in one workbook
 * (one sheet each). A report has no other Excel button.
 */
export function ExportMenu({ report, period, periodText, aging }: { report: ExportReport; period: ReportPeriod; periodText: string; aging?: string }) {
  const href = (r: ExportReport, extra = "") => `/reports/export/${r}?from=${period.from}&to=${period.to}${extra}`
  return (
    <div className="inline-flex">
      <Button asChild variant="secondary" size="sm" className="rounded-r-none">
        <a href={href(report, aging ? `&aging=${aging}` : "")} download><Download /> Download Excel</a>
      </Button>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="secondary" size="icon-sm" aria-label="More downloads" className="rounded-l-none border-l border-border">
            <ChevronDown />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-72">
          <DropdownMenuItem asChild>
            <a href={href("all")} download className="flex-col items-start gap-0">
              <span className="font-medium">Everything in one file</span>
              <span className="text-xs text-muted-foreground">Every report, one sheet each ({periodText})</span>
            </a>
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  )
}
