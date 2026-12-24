"use client"

import Link from "next/link"
import { KeyRound } from "lucide-react"
import { type DataColumn, DataTableList } from "@/components/layout/data-table"
import { Button } from "@/components/ui/button"
import type { LoginRequestRow } from "@/features/employees/employees.queries"

const columns: DataColumn<LoginRequestRow>[] = [
  { title: "No.", value: (e) => e.employeeNo, cell: (e) => <span className="font-mono text-xs">{e.employeeNo}</span> },
  {
    title: "Name", value: (e) => e.fullName, search: (e) => (e.accountType === "system" ? "System account" : ""), hideable: false,
    cell: (e) => (
      <span className="font-medium">
        {e.fullName}
        {e.accountType === "system" ? <span className="block text-xs font-normal text-muted-foreground">System account</span> : null}
        {e.jobTitle ? <span className="block text-xs font-normal text-muted-foreground md:hidden">{e.jobTitle}</span> : null}
      </span>
    ),
  },
  { title: "Type", value: (e) => (e.type === "field" ? "Field" : "Office") },
  { title: "Job title or position", value: (e) => e.jobTitle, className: "hidden md:table-cell" },
  { title: "Email", value: (e) => e.email, cell: (e) => e.email ?? <span className="text-muted-foreground">none</span>, className: "hidden lg:table-cell" },
  {
    title: "Add login", value: () => "", sortable: false, hideable: false, className: "w-36 text-right",
    cell: (e) => (
      <Button asChild size="sm" variant="outline">
        <Link href={`/admin/login-requests?employee=${e.id}`} scroll={false}><KeyRound /> Add login</Link>
      </Button>
    ),
  },
]

/** Employees who still have no login, each with an Add login button that opens the window (?employee=<id>). */
export function LoginRequestsTable({ rows }: { rows: LoginRequestRow[] }) {
  return (
    <DataTableList
      rows={rows} columns={columns} noun="employees" searchHint="Name, number, type or job title" emptyText="Everyone has a login."
      cards={{ of: (e) => e.type, options: [{ value: "office", label: "Office" }, { value: "field", label: "Field" }] }}
    />
  )
}
