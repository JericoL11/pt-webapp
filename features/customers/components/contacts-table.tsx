import { StatusBadge } from "@/components/layout/status-badge"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import type { ContactRow } from "@/features/customers/customers.queries"

/** The contact persons on a customer's details page, the main one first. They are changed in the customer's Edit window. */
export function ContactsTable({ rows }: { rows: ContactRow[] }) {
  if (rows.length === 0) return <p className="rounded-md border border-dashed p-6 text-center text-sm text-muted-foreground">No contact persons yet.</p>
  return (
    <div className="overflow-hidden rounded-md border">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Contact person</TableHead>
            <TableHead>Position</TableHead>
            <TableHead>Phone number</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((c) => (
            <TableRow key={c.id}>
              <TableCell className="whitespace-normal">
                <span className="font-medium">{c.name}</span> {c.isMain ? <StatusBadge status="main-contact" /> : null}
              </TableCell>
              <TableCell className="whitespace-normal">{c.position ?? "—"}</TableCell>
              <TableCell>{c.phone ?? "—"}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  )
}
