import Link from "next/link"
import { ViewDetailsButton } from "@/components/layout/view-details-button"
import { VipBadge } from "@/components/layout/vip-badge"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import type { CustomerRow } from "@/features/customers/customers.queries"

/** The Customers list. The name and the "View details" icon open the customer's details page. */
export function CustomersTable({ rows }: { rows: CustomerRow[] }) {
  if (rows.length === 0) {
    return <p className="rounded-md border border-dashed p-8 text-center text-sm text-muted-foreground">No customers match.</p>
  }
  return (
    <div className="overflow-hidden rounded-md border">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Customer</TableHead>
            <TableHead className="hidden md:table-cell">Contact person</TableHead>
            <TableHead className="hidden md:table-cell">Phone</TableHead>
            <TableHead className="text-right">Vehicles</TableHead>
            <TableHead className="w-20 text-right">Action</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((c) => (
            <TableRow key={c.id}>
              <TableCell>
                <div className="flex flex-wrap items-center gap-2">
                  <Link href={`/customers/${c.id}`} className="font-medium underline-offset-4 hover:underline">{c.name}</Link>
                  {c.isVip ? <VipBadge /> : null}
                </div>
              </TableCell>
              <TableCell className="hidden md:table-cell">{c.contactPerson ?? "—"}</TableCell>
              <TableCell className="hidden md:table-cell">{c.phone ?? "—"}</TableCell>
              <TableCell className="text-right tabular-nums">{c.vehicleCount}</TableCell>
              <TableCell>
                <div className="flex items-center justify-end gap-1">
                  <ViewDetailsButton href={`/customers/${c.id}`} name={c.name} />
                </div>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  )
}
