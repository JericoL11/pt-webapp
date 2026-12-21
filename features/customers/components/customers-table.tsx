import Link from "next/link"
import { ChevronRight } from "lucide-react"
import { IconTooltip } from "@/components/layout/icon-tooltip"
import { VipBadge } from "@/components/layout/vip-badge"
import { Button } from "@/components/ui/button"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import type { CustomerRow } from "@/features/customers/customers.queries"

/** The Customers list. The name opens the customer's details page. */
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
            <TableHead className="w-12"><span className="sr-only">Open</span></TableHead>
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
                <IconTooltip label="Open">
                  <Button asChild variant="ghost" size="icon-sm" aria-label={`Open ${c.name}`}>
                    <Link href={`/customers/${c.id}`}><ChevronRight /></Link>
                  </Button>
                </IconTooltip>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  )
}
