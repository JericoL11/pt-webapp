"use client"

import Link from "next/link"
import { Pencil } from "lucide-react"
import { formatDate, manilaDay } from "@/lib/format"
import { CreatedAt } from "@/components/layout/created-at"
import { type DataColumn, DataTableList } from "@/components/layout/data-table"
import { IconTooltip } from "@/components/layout/icon-tooltip"
import { StatusBadge } from "@/components/layout/status-badge"
import { ViewDetailsButton } from "@/components/layout/view-details-button"
import { Button } from "@/components/ui/button"
import type { EmployeeRow } from "@/features/employees/employees.queries"
import { ROLE_LABELS } from "@/lib/auth/roles"

const loginDetail = (e: EmployeeRow) =>
  e.login ? `${ROLE_LABELS[e.login.role]}${!e.login.isActive ? " · switched off" : ""}${e.login.mustChangePassword ? " · temporary password" : ""}` : ""

/** Mechanics and helpers have their own pages. */
const detailsHref = (e: EmployeeRow) => (e.type === "field" ? `/mechanics/${e.id}` : `/admin/employees/${e.id}`)

const columns: DataColumn<EmployeeRow>[] = [
  { title: "No.", value: (e) => e.employeeNo, cell: (e) => <span className="font-mono text-xs">{e.employeeNo}</span> },
  {
    title: "Name", value: (e) => e.fullName, search: (e) => `${e.phone ?? ""} ${e.accountType === "system" ? "System account" : ""}`, hideable: false,
    cell: (e) => (
      <span className="font-medium">
        <Link href={detailsHref(e)} className="underline-offset-4 hover:underline">{e.fullName}</Link>
        {e.accountType === "system" ? <span className="block text-xs font-normal text-muted-foreground">System account</span> : null}
      </span>
    ),
  },
  { title: "Type", value: (e) => (e.type === "field" ? "Field" : "Office") },
  { title: "Job title or position", value: (e) => e.jobTitle, className: "hidden md:table-cell" },
  { title: "Email", value: (e) => e.email, cell: (e) => e.email ?? <span className="text-muted-foreground">none</span>, className: "hidden lg:table-cell" },
  {
    title: "Login", value: (e) => e.login?.username ?? "No login", search: loginDetail,
    cell: (e) =>
      e.login ? (
        <div className="flex flex-col">
          <span>{e.login.username}</span>
          <span className="text-xs text-muted-foreground">{loginDetail(e)}</span>
        </div>
      ) : <span className="text-muted-foreground">No login</span>,
  },
  { title: "Created", value: (e) => e.createdAt, search: (e) => formatDate(manilaDay(e.createdAt)), cell: (e) => <CreatedAt value={e.createdAt} />, className: "hidden lg:table-cell" },
  { title: "Status", value: (e) => (e.isActive ? "active" : "inactive"), cell: (e) => <StatusBadge status={e.isActive ? "active" : "inactive"} /> },
  {
    title: "Action", value: () => "", sortable: false, hideable: false, className: "w-20 text-right",
    cell: (e) => (
      <div className="flex items-center justify-end gap-1">
        <ViewDetailsButton href={detailsHref(e)} name={e.fullName} />
        <IconTooltip label="Edit">
          <Button asChild variant="ghost" size="icon-sm" aria-label={`Edit ${e.fullName}`}>
            <Link href={`${detailsHref(e)}/edit`}><Pencil /></Link>
          </Button>
        </IconTooltip>
      </div>
    ),
  },
]

/** The Employees list: office staff with their logins, and mechanics and helpers. */
export function EmployeesTable({ rows }: { rows: EmployeeRow[] }) {
  return (
    <DataTableList
      rows={rows} columns={columns} noun="employees" searchHint="Name, number, email, username or role"
      cards={{ of: (e) => (e.isActive ? "active" : "inactive"), options: [{ value: "active", label: "Active" }, { value: "inactive", label: "Inactive" }] }}
    />
  )
}
