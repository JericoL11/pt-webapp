"use client"

import { type DataColumn, DataTableList } from "@/components/layout/data-table"
import { StatusBadge } from "@/components/layout/status-badge"
import { Badge } from "@/components/ui/badge"
import { UserRowActions } from "@/features/users/components/user-row-actions"
import type { UserRow } from "@/features/users/users.queries"
import { ROLE_LABELS } from "@/lib/auth/roles"

/** Every login with its employee. The signed-in Admin's own row has no actions. */
export function UsersTable({ rows, currentUserId }: { rows: UserRow[]; currentUserId: string }) {
  const columns: DataColumn<UserRow>[] = [
    {
      title: "Username", value: (u) => u.username, hideable: false,
      cell: (u) => <span className="font-medium">{u.username}{u.id === currentUserId ? <span className="ml-2 text-xs text-muted-foreground">(you)</span> : null}</span>,
    },
    {
      title: "Name", value: (u) => u.fullName, search: (u) => `${u.employeeNo} ${u.jobTitle ?? ""}`,
      cell: (u) => (
        <div className="flex flex-col">
          <span>{u.fullName}</span>
          <span className="text-xs text-muted-foreground">{u.employeeNo}{u.jobTitle ? ` · ${u.jobTitle}` : ""}</span>
        </div>
      ),
    },
    { title: "Role", value: (u) => ROLE_LABELS[u.role], cell: (u) => <Badge variant={u.role === "admin" ? "default" : "secondary"}>{ROLE_LABELS[u.role]}</Badge> },
    { title: "Email", value: (u) => u.email, cell: (u) => u.email ?? <span className="text-muted-foreground">none</span>, className: "hidden lg:table-cell" },
    {
      title: "Status", value: (u) => (u.isActive ? "active" : "switched off"), search: (u) => (u.mustChangePassword ? "temporary password" : ""),
      cell: (u) => (
        <div className="flex flex-wrap gap-1">
          <StatusBadge status={u.isActive ? "active" : "inactive"} label={u.isActive ? undefined : "Switched off"} />
          {u.mustChangePassword ? <Badge variant="outline">Temporary password</Badge> : null}
        </div>
      ),
    },
    {
      title: "Actions", value: () => "", sortable: false, hideable: false, className: "w-12",
      cell: (u) => (u.id === currentUserId ? null : <UserRowActions userId={u.id} username={u.username} fullName={u.fullName} role={u.role} isActive={u.isActive} />),
    },
  ]
  return (
    <DataTableList
      rows={rows} columns={columns} noun="users" searchHint="Username, name, email, role or status"
      cards={{ of: (u) => (u.isActive ? "active" : "inactive"), options: [{ value: "active", label: "Active" }, { value: "inactive", label: "Switched off" }] }}
    />
  )
}
