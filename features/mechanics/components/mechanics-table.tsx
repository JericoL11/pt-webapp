"use client"

import Link from "next/link"
import { Pencil } from "lucide-react"
import { type DataColumn, DataTableList } from "@/components/layout/data-table"
import { IconTooltip } from "@/components/layout/icon-tooltip"
import { StatusBadge } from "@/components/layout/status-badge"
import { Button } from "@/components/ui/button"
import type { MechanicRow } from "@/features/mechanics/mechanics.queries"
import { POSITION_LABELS } from "@/features/mechanics/mechanics.schema"
import { formatDate, formatMoney } from "@/lib/format"

/** The Mechanics list. Pay and the edit link only appear for roles that manage mechanics (pay is not even sent to anyone else). */
export function MechanicsTable({ rows, canManage }: { rows: MechanicRow[]; canManage: boolean }) {
  const columns: DataColumn<MechanicRow>[] = [
    { title: "No.", value: (m) => m.employeeNo, cell: (m) => <span className="font-mono text-xs">{m.employeeNo}</span> },
    { title: "Name", value: (m) => m.fullName, cell: (m) => <span className="font-medium">{m.fullName}</span>, hideable: false },
    { title: "Position", value: (m) => POSITION_LABELS[m.position] },
    { title: "Phone", value: (m) => m.phone, className: "hidden md:table-cell" },
    { title: "Hired", value: (m) => m.hireDate, cell: (m) => formatDate(m.hireDate), className: "hidden lg:table-cell" },
    ...(canManage
      ? [{ title: "Daily rate", value: (m: MechanicRow) => m.dailyRate, cell: (m: MechanicRow) => formatMoney(m.dailyRate), numeric: true, className: "hidden md:table-cell" }]
      : []),
    { title: "Status", value: (m) => (m.isActive ? "active" : "inactive"), cell: (m) => <StatusBadge status={m.isActive ? "active" : "inactive"} /> },
    ...(canManage
      ? [{
          title: "Edit", value: () => "", sortable: false, hideable: false, className: "w-12",
          cell: (m: MechanicRow) => (
            <IconTooltip label="Edit">
              <Button asChild variant="ghost" size="icon-sm" aria-label={`Edit ${m.fullName}`}>
                <Link href={`/mechanics/${m.id}/edit`}><Pencil /></Link>
              </Button>
            </IconTooltip>
          ),
        }]
      : []),
  ]
  return (
    <DataTableList
      rows={rows} columns={columns} noun="mechanics" searchHint="Name, number, position, phone or status"
      cards={{ of: (m) => (m.isActive ? "active" : "inactive"), options: [{ value: "active", label: "Active" }, { value: "inactive", label: "Inactive" }] }}
    />
  )
}
