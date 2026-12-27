import Link from "next/link"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import type { TypeVehicle } from "@/features/vehicle-types/vehicle-types.queries"

/** The vehicles of one type, each linking to its customer. */
export function TypeVehiclesTable({ rows }: { rows: TypeVehicle[] }) {
  if (rows.length === 0) {
    return <p className="rounded-md border border-dashed p-8 text-center text-sm text-muted-foreground">No vehicles have this type yet.</p>
  }
  return (
    <div className="overflow-hidden rounded-md border">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Customer</TableHead>
            <TableHead>Plate or number</TableHead>
            <TableHead className="hidden sm:table-cell">Brand</TableHead>
            <TableHead className="hidden sm:table-cell">Model</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((v) => (
            <TableRow key={v.id}>
              <TableCell>
                <Link href={`/customers/${v.customerId}`} className="font-medium underline-offset-4 hover:underline">{v.customerName}</Link>
              </TableCell>
              <TableCell className="font-mono text-xs">{v.label}</TableCell>
              <TableCell className="hidden sm:table-cell">{v.brand ?? "—"}</TableCell>
              <TableCell className="hidden sm:table-cell">{v.model ?? "—"}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  )
}
