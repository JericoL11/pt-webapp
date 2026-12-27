"use client"

import Link from "next/link"
import { ArrowRight } from "lucide-react"
import { type DataColumn, DataTableList } from "@/components/layout/data-table"
import { StatusBadge } from "@/components/layout/status-badge"
import { Button } from "@/components/ui/button"
import { NOT_FROM_LIST, type SystemUpdate } from "@/features/system-updates/updates"
import { formatDate } from "@/lib/format"

const statusOf = (u: SystemUpdate) => (u.releasedOn ? "live" : "in-testing")
const wrap = "max-w-xs whitespace-normal"

/** The changes, newest first (the order they are given in). */
export function UpdatesTable({ rows }: { rows: SystemUpdate[] }) {
  const columns: DataColumn<SystemUpdate>[] = [
    { title: "Date", value: (u) => u.date, search: (u) => formatDate(u.date), cell: (u) => formatDate(u.date), className: "hidden md:table-cell" },
    {
      title: "Module", value: (u) => u.module, hideable: false,
      cell: (u) => (
        <>
          <span className="font-medium">{u.module}</span>
          <div className="text-xs whitespace-normal text-muted-foreground md:hidden">{formatDate(u.date)}</div>
        </>
      ),
    },
    { title: "Client's suggestion", value: (u) => u.suggestion ?? NOT_FROM_LIST, cell: (u) => <div className={`${wrap} ${u.suggestion ? "" : "text-muted-foreground"}`}>{u.suggestion ?? NOT_FROM_LIST}</div>, className: "hidden lg:table-cell" },
    { title: "What we did", value: (u) => u.done, cell: (u) => <div className={`${wrap} min-w-40`}>{u.done}</div> },
    {
      title: "Status", value: (u) => (u.releasedOn ? "Live" : "In testing"),
      cell: (u) => (
        <>
          <StatusBadge status={statusOf(u)} />
          {u.releasedOn ? <div className="text-xs text-muted-foreground">{formatDate(u.releasedOn)}</div> : null}
        </>
      ),
    },
    {
      title: "Action", value: () => "", sortable: false, hideable: false, className: "w-12 text-right",
      cell: (u) => (
        <Button asChild variant="ghost" size="icon-sm" aria-label={`Show in ${u.module}: ${u.done}`}>
          <Link href={u.href}><ArrowRight /></Link>
        </Button>
      ),
    },
  ]
  return (
    <DataTableList
      rows={rows} columns={columns} noun="changes" searchHint="Date, module or words"
      cards={{ of: statusOf, options: [{ value: "in-testing", label: "In testing" }, { value: "live", label: "Live" }] }}
    />
  )
}
