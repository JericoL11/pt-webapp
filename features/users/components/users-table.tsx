import { StatusBadge } from "@/components/layout/status-badge"
import { Badge } from "@/components/ui/badge"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { UserRowActions } from "@/features/users/components/user-row-actions"
import type { UserRow } from "@/features/users/users.queries"
import { ROLE_LABELS } from "@/lib/auth/roles"

export function UsersTable({ rows, currentUserId }: { rows: UserRow[]; currentUserId: string }) {
  if (rows.length === 0) {
    return <p className="rounded-md border border-dashed p-8 text-center text-sm text-muted-foreground">No users match.</p>
  }
  return (
    <div className="overflow-hidden rounded-md border">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Username</TableHead>
            <TableHead>Name</TableHead>
            <TableHead>Role</TableHead>
            <TableHead className="hidden lg:table-cell">Email</TableHead>
            <TableHead>Status</TableHead>
            <TableHead className="w-12"><span className="sr-only">Actions</span></TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((u) => (
            <TableRow key={u.id}>
              <TableCell className="font-medium">{u.username}{u.id === currentUserId ? <span className="ml-2 text-xs text-muted-foreground">(you)</span> : null}</TableCell>
              <TableCell>
                <div className="flex flex-col">
                  <span>{u.fullName}</span>
                  <span className="text-xs text-muted-foreground">{u.employeeNo}{u.jobTitle ? ` · ${u.jobTitle}` : ""}</span>
                </div>
              </TableCell>
              <TableCell><Badge variant={u.role === "admin" ? "default" : "secondary"}>{ROLE_LABELS[u.role]}</Badge></TableCell>
              <TableCell className="hidden lg:table-cell">{u.email ?? <span className="text-muted-foreground">none</span>}</TableCell>
              <TableCell>
                <div className="flex flex-wrap gap-1">
                  <StatusBadge status={u.isActive ? "active" : "inactive"} label={u.isActive ? undefined : "Switched off"} />
                  {u.mustChangePassword ? <Badge variant="outline">Temporary password</Badge> : null}
                </div>
              </TableCell>
              <TableCell>
                {u.id === currentUserId ? null : (
                  <UserRowActions userId={u.id} username={u.username} fullName={u.fullName} role={u.role} isActive={u.isActive} />
                )}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  )
}
