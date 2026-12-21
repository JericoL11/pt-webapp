import Link from "next/link"
import { Pencil } from "lucide-react"
import { IconTooltip } from "@/components/layout/icon-tooltip"
import { Button } from "@/components/ui/button"
import { StatusBadge } from "@/components/layout/status-badge"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import type { MechanicRow } from "@/features/mechanics/mechanics.queries"
import { POSITION_LABELS } from "@/features/mechanics/mechanics.schema"
import { formatDate, formatMoney } from "@/lib/format"

/** The Mechanics list. Pay and the edit link only appear for roles that manage mechanics. */
export function MechanicsTable({ rows, canManage }: { rows: MechanicRow[]; canManage: boolean }) {
  if (rows.length === 0) {
    return <p className="rounded-md border border-dashed p-8 text-center text-sm text-muted-foreground">No mechanics match.</p>
  }
  return (
    <div className="overflow-hidden rounded-md border">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>No.</TableHead>
            <TableHead>Name</TableHead>
            <TableHead>Position</TableHead>
            <TableHead className="hidden md:table-cell">Phone</TableHead>
            <TableHead className="hidden lg:table-cell">Hired</TableHead>
            {canManage ? <TableHead className="hidden text-right md:table-cell">Daily rate</TableHead> : null}
            <TableHead>Status</TableHead>
            {canManage ? <TableHead className="w-12"><span className="sr-only">Edit</span></TableHead> : null}
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((m) => (
            <TableRow key={m.id}>
              <TableCell className="font-mono text-xs">{m.employeeNo}</TableCell>
              <TableCell className="font-medium">{m.fullName}</TableCell>
              <TableCell>{POSITION_LABELS[m.position]}</TableCell>
              <TableCell className="hidden md:table-cell">{m.phone ?? "—"}</TableCell>
              <TableCell className="hidden lg:table-cell">{formatDate(m.hireDate)}</TableCell>
              {canManage ? <TableCell className="hidden text-right tabular-nums md:table-cell">{formatMoney(m.dailyRate)}</TableCell> : null}
              <TableCell>
                <StatusBadge status={m.isActive ? "active" : "inactive"} />
              </TableCell>
              {canManage ? (
                <TableCell>
                  <IconTooltip label="Edit">
                    <Button asChild variant="ghost" size="icon-sm" aria-label={`Edit ${m.fullName}`}>
                      <Link href={`/mechanics/${m.id}/edit`}><Pencil /></Link>
                    </Button>
                  </IconTooltip>
                </TableCell>
              ) : null}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  )
}
