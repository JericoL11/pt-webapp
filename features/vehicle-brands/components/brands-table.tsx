"use client"

import Link from "next/link"
import { Pencil } from "lucide-react"
import { type DataColumn, DataTableList } from "@/components/layout/data-table"
import { IconTooltip } from "@/components/layout/icon-tooltip"
import { StatusBadge } from "@/components/layout/status-badge"
import { Button } from "@/components/ui/button"
import type { BrandRow } from "@/features/vehicle-brands/vehicle-brands.queries"

/** The vehicle brands list. */
export function BrandsTable({ rows, canManage }: { rows: BrandRow[]; canManage: boolean }) {
  const columns: DataColumn<BrandRow>[] = [
    { title: "Brand", value: (b) => b.name, cell: (b) => <span className="font-medium">{b.name}</span>, hideable: false },
    { title: "Vehicles", value: (b) => b.vehicles, numeric: true },
    { title: "Status", value: (b) => (b.isActive ? "active" : "inactive"), cell: (b) => <StatusBadge status={b.isActive ? "active" : "inactive"} /> },
    ...(canManage
      ? [{
          title: "Edit", value: () => "", sortable: false, hideable: false, className: "w-12",
          cell: (b: BrandRow) => (
            <IconTooltip label="Edit">
              <Button asChild variant="ghost" size="icon-sm" aria-label={`Edit ${b.name}`}>
                <Link href={`/vehicles/brands/${b.id}/edit`}><Pencil /></Link>
              </Button>
            </IconTooltip>
          ),
        }]
      : []),
  ]
  return (
    <DataTableList
      rows={rows} columns={columns} noun="brands" searchHint="Brand name or status"
      cards={{ of: (b) => (b.isActive ? "active" : "inactive"), options: [{ value: "active", label: "Active" }, { value: "inactive", label: "Inactive" }] }}
    />
  )
}
