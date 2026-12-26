"use client"

import Link from "next/link"
import { formatDate, manilaDay } from "@/lib/format"
import { CreatedAt } from "@/components/layout/created-at"
import { type DataColumn, DataTableList } from "@/components/layout/data-table"
import { ViewDetailsButton } from "@/components/layout/view-details-button"
import { VipBadge } from "@/components/layout/vip-badge"
import type { CustomerRow } from "@/features/customers/customers.queries"

const columns: DataColumn<CustomerRow>[] = [
  {
    title: "Customer", value: (c) => c.name, search: (c) => `${c.isVip ? "VIP" : "Regular"} ${c.keywords}`, hideable: false,
    cell: (c) => (
      <div className="flex flex-wrap items-center gap-2">
        <Link href={`/customers/${c.id}`} className="font-medium underline-offset-4 hover:underline">{c.name}</Link>
        {c.isVip ? <VipBadge /> : null}
      </div>
    ),
  },
  {
    title: "Contact person", value: (c) => c.contactPerson, className: "hidden md:table-cell",
    cell: (c) => (c.contactPerson ? <>{c.contactPerson}{c.otherContacts > 0 ? <span className="text-xs text-muted-foreground"> +{c.otherContacts} more</span> : null}</> : "—"),
  },
  { title: "Phone", value: (c) => c.phone, className: "hidden md:table-cell" },
  { title: "Created", value: (c) => c.createdAt, search: (c) => formatDate(manilaDay(c.createdAt)), cell: (c) => <CreatedAt value={c.createdAt} />, className: "hidden lg:table-cell" },
  { title: "Vehicles", value: (c) => c.vehicleCount, numeric: true },
  {
    title: "Action", value: () => "", sortable: false, hideable: false, className: "w-20 text-right",
    cell: (c) => (
      <div className="flex items-center justify-end gap-1">
        <ViewDetailsButton href={`/customers/${c.id}`} name={c.name} />
      </div>
    ),
  },
]

/** The Customers list. The name and the "View details" icon open the customer's details page. The search also finds a vehicle's plate, chassis or serial number, and "VIP" finds the VIP customers. */
export function CustomersTable({ rows }: { rows: CustomerRow[] }) {
  return (
    <DataTableList
      rows={rows} columns={columns} noun="customers" searchHint="Name, contact, TIN, phone, plate or VIP"
      cards={{ of: (c) => (c.isVip ? "vip" : "regular"), options: [{ value: "vip", label: "VIP" }, { value: "regular", label: "Regular" }] }}
    />
  )
}
