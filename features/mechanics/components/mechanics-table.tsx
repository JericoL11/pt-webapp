"use client"

import Link from "next/link"
import { Pencil } from "lucide-react"
import { CreatedAt } from "@/components/layout/created-at"
import { type DataColumn, DataTableList } from "@/components/layout/data-table"
import { IconTooltip } from "@/components/layout/icon-tooltip"
import { StatusBadge } from "@/components/layout/status-badge"
import { ViewDetailsButton } from "@/components/layout/view-details-button"
import { Button } from "@/components/ui/button"
import type { MechanicRow } from "@/features/mechanics/mechanics.queries"
import { POSITION_LABELS } from "@/features/mechanics/mechanics.schema"
import { formatDate, formatMoney, manilaDay } from "@/lib/format"

/** The Mechanics list. Pay and the edit icon only appear for roles that manage mechanics (pay is not even sent to anyone else). */
export function MechanicsTable({ rows, canManage }: { rows: MechanicRow[]; canManage: boolean }) {
  const columns: DataColumn<MechanicRow>[] = [
    { title: "No.", value: (m) => m.employeeNo, cell: (m) => <span className="font-mono text-xs">{m.employeeNo}</span> },
    { title: "Name", value: (m) => m.fullName, cell: (m) => <Link href={`/mechanics/${m.id}`} className="font-medium underline-offset-4 hover:underline">{m.fullName}</Link>, hideable: false },
    { title: "Position", value: (m) => POSITION_LABELS[m.position] },
    { title: "Phone", value: (m) => m.phone, className: "hidden md:table-cell" },
    { title: "Hired", value: (m) => m.hireDate, cell: (m) => formatDate(m.hireDate), className: "hidden lg:table-cell" },
    { title: "Created", value: (m) => m.createdAt, search: (m) => formatDate(manilaDay(m.createdAt)), cell: (m) => <CreatedAt value={m.createdAt} />, className: "hidden lg:table-cell" },
    ...(canManage
      ? [{ title: "Daily rate", value: (m: MechanicRow) => m.dailyRate, cell: (m: MechanicRow) => formatMoney(m.dailyRate), numeric: true, className: "hidden md:table-cell" }]
      : []),
    { title: "Status", value: (m) => (m.isActive ? "active" : "inactive"), cell: (m) => <StatusBadge status={m.isActive ? "active" : "inactive"} /> },
    {
      title: "Action", value: () => "", sortable: false, hideable: false, className: "w-20 text-right",
      cell: (m) => (
        <div className="flex items-center justify-end gap-1">
          <ViewDetailsButton href={`/mechanics/${m.id}`} name={m.fullName} />
          {canManage ? (
            <IconTooltip label="Edit">
              <Button asChild variant="ghost" size="icon-sm" aria-label={`Edit ${m.fullName}`}>
                <Link href={`/mechanics/${m.id}/edit`}><Pencil /></Link>
              </Button>
            </IconTooltip>
          ) : null}
        </div>
      ),
    },
  ]
  return (
    <DataTableList
      rows={rows} columns={columns} noun="mechanics" searchHint="Name, number, position, phone or status"
      cards={{ of: (m) => (m.isActive ? "active" : "inactive"), options: [{ value: "active", label: "Active" }, { value: "inactive", label: "Inactive" }] }}
    />
  )
}
