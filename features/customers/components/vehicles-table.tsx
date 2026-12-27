import Link from "next/link"
import { Pencil } from "lucide-react"
import { IconTooltip } from "@/components/layout/icon-tooltip"
import { StatusBadge } from "@/components/layout/status-badge"
import { Button } from "@/components/ui/button"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { DeleteVehicleButton } from "@/features/customers/components/delete-vehicle-button"
import type { VehicleRow } from "@/features/customers/customers.queries"
import { vehicleLabel } from "@/features/customers/customers.schema"
import { formatDate } from "@/lib/format"

/** A customer's vehicles. Edit and delete only appear for roles that may use them. */
export function VehiclesTable({
  rows, baseHref, canEdit, canDelete,
}: {
  rows: VehicleRow[]; baseHref: string; canEdit: boolean; canDelete: boolean
}) {
  if (rows.length === 0) {
    return <p className="rounded-md border border-dashed p-8 text-center text-sm text-muted-foreground">No vehicles yet.</p>
  }
  const showActions = canEdit || canDelete
  return (
    <div className="overflow-hidden rounded-md border">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Unit</TableHead>
            <TableHead className="hidden sm:table-cell">Brand</TableHead>
            <TableHead>Plate</TableHead>
            <TableHead className="hidden md:table-cell">Chassis no.</TableHead>
            <TableHead className="hidden md:table-cell">Engine no.</TableHead>
            <TableHead className="hidden lg:table-cell">Serial no.</TableHead>
            <TableHead>Warranty</TableHead>
            {showActions ? <TableHead className="w-24"><span className="sr-only">Actions</span></TableHead> : null}
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((v) => (
            <TableRow key={v.id}>
              <TableCell>
                <div className="font-medium">{v.unitType ?? "Unit"}</div>
                {v.brand ? <div className="text-xs text-muted-foreground sm:hidden">{v.brand}</div> : null}
                {v.makeModel ? <div className="text-xs text-muted-foreground">{v.makeModel}</div> : null}
              </TableCell>
              <TableCell className="hidden sm:table-cell">{v.brand ?? "—"}</TableCell>
              <TableCell className="font-mono text-xs">{v.plateNo ?? "—"}</TableCell>
              <TableCell className="hidden font-mono text-xs md:table-cell">{v.chassisNo ?? "—"}</TableCell>
              <TableCell className="hidden font-mono text-xs md:table-cell">{v.engineNo ?? "—"}</TableCell>
              <TableCell className="hidden font-mono text-xs lg:table-cell">{v.serialNo ?? "—"}</TableCell>
              <TableCell>
                {v.underWarranty === null && !v.purchaseDate ? (
                  "—"
                ) : (
                  <div className="space-y-0.5">
                    {v.underWarranty === null ? null : (
                      <>
                        <StatusBadge status={v.underWarranty ? "warranty" : "inactive"} label={v.underWarranty ? "Under warranty" : "Out of warranty"} />
                        <div className="text-xs text-muted-foreground">until {formatDate(v.warrantyUntil)}</div>
                      </>
                    )}
                    {v.purchaseDate ? <div className="text-xs text-muted-foreground">bought {formatDate(v.purchaseDate)}</div> : null}
                  </div>
                )}
              </TableCell>
              {showActions ? (
                <TableCell>
                  <div className="flex justify-end gap-1">
                    {canEdit ? (
                      <IconTooltip label="Edit">
                        <Button asChild variant="ghost" size="icon-sm" aria-label={`Edit ${vehicleLabel(v)}`}>
                          <Link href={`${baseHref}?vehicle=${v.id}`} scroll={false}><Pencil /></Link>
                        </Button>
                      </IconTooltip>
                    ) : null}
                    {canDelete ? <DeleteVehicleButton id={v.id} label={vehicleLabel(v)} /> : null}
                  </div>
                </TableCell>
              ) : null}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  )
}
