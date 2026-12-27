"use client"

import Link from "next/link"
import { Pencil } from "lucide-react"
import { formatDate, manilaDay } from "@/lib/format"
import { CreatedAt } from "@/components/layout/created-at"
import { type DataColumn, DataTableList } from "@/components/layout/data-table"
import { DeleteRecordButton } from "@/components/layout/delete-record-button"
import { IconTooltip } from "@/components/layout/icon-tooltip"
import { StatusBadge } from "@/components/layout/status-badge"
import { ViewDetailsButton } from "@/components/layout/view-details-button"
import { Button } from "@/components/ui/button"
import { deleteBrand } from "@/features/vehicle-brands/vehicle-brands.actions"
import type { BrandRow } from "@/features/vehicle-brands/vehicle-brands.queries"

/** The vehicle brands list. */
export function BrandsTable({ rows, canManage }: { rows: BrandRow[]; canManage: boolean }) {
  const columns: DataColumn<BrandRow>[] = [
    { title: "Brand", value: (b) => b.name, cell: (b) => <Link href={`/vehicles/brands/${b.id}`} className="font-medium underline-offset-4 hover:underline">{b.name}</Link>, hideable: false },
    { title: "Vehicles", value: (b) => b.vehicles, numeric: true },
    { title: "Created", value: (b) => b.createdAt, search: (b) => formatDate(manilaDay(b.createdAt)), cell: (b) => <CreatedAt value={b.createdAt} />, className: "hidden lg:table-cell" },
    { title: "Status", value: (b) => (b.isActive ? "active" : "inactive"), cell: (b) => <StatusBadge status={b.isActive ? "active" : "inactive"} /> },
    ...(canManage
      ? [{
          title: "Action", value: () => "", sortable: false, hideable: false, className: "w-28 text-right",
          cell: (b: BrandRow) => (
            <div className="flex items-center justify-end gap-1">
              <ViewDetailsButton href={`/vehicles/brands/${b.id}`} name={b.name} />
              <IconTooltip label="Edit">
                <Button asChild variant="ghost" size="icon-sm" aria-label={`Edit ${b.name}`}>
                  <Link href={`/vehicles/brands/${b.id}?edit=1`}><Pencil /></Link>
                </Button>
              </IconTooltip>
              <DeleteRecordButton
                icon name={b.name} action={() => deleteBrand(b.id)}
                description="No vehicle has this brand. It leaves the list and can no longer be chosen; its History is kept."
                blocked={b.vehicles > 0 ? "Vehicles use it, so it cannot be deleted. Switch it off instead." : undefined}
              />
            </div>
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
