import Link from "next/link"
import { Pencil } from "lucide-react"
import { IconTooltip } from "@/components/layout/icon-tooltip"
import { Button } from "@/components/ui/button"
import { StatusBadge } from "@/components/layout/status-badge"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import type { EmployeeRow } from "@/features/employees/employees.queries"
import { ROLE_LABELS } from "@/lib/auth/roles"

export function EmployeesTable({ rows }: { rows: EmployeeRow[] }) {
  if (rows.length === 0) {
    return <p className="rounded-md border border-dashed p-8 text-center text-sm text-muted-foreground">No employees match.</p>
  }
  return (
    <div className="overflow-hidden rounded-md border">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>No.</TableHead>
            <TableHead>Name</TableHead>
            <TableHead>Type</TableHead>
            <TableHead className="hidden md:table-cell">Job title or position</TableHead>
            <TableHead className="hidden lg:table-cell">Email</TableHead>
            <TableHead>Login</TableHead>
            <TableHead>Status</TableHead>
            <TableHead className="w-12"><span className="sr-only">Edit</span></TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((e) => (
            <TableRow key={e.id}>
              <TableCell className="font-mono text-xs">{e.employeeNo}</TableCell>
              <TableCell className="font-medium">
                {e.fullName}
                {e.accountType === "system" ? <span className="block text-xs font-normal text-muted-foreground">System account</span> : null}
              </TableCell>
              <TableCell>{e.type === "field" ? "Field" : "Office"}</TableCell>
              <TableCell className="hidden md:table-cell">{e.jobTitle ?? "—"}</TableCell>
              <TableCell className="hidden lg:table-cell">{e.email ?? <span className="text-muted-foreground">none</span>}</TableCell>
              <TableCell>
                {e.login ? (
                  <div className="flex flex-col">
                    <span>{e.login.username}</span>
                    <span className="text-xs text-muted-foreground">
                      {ROLE_LABELS[e.login.role]}{!e.login.isActive ? " · switched off" : ""}{e.login.mustChangePassword ? " · temporary password" : ""}
                    </span>
                  </div>
                ) : (
                  <span className="text-muted-foreground">{e.type === "field" ? "Does not sign in" : "No login"}</span>
                )}
              </TableCell>
              <TableCell>
                <StatusBadge status={e.isActive ? "active" : "inactive"} />
              </TableCell>
              <TableCell>
                <IconTooltip label="Edit">
                  <Button asChild variant="ghost" size="icon-sm" aria-label={`Edit ${e.fullName}`}>
                    <Link href={e.type === "field" ? `/mechanics/${e.id}/edit` : `/admin/employees/${e.id}/edit`}><Pencil /></Link>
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
