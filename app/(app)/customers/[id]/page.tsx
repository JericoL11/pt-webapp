import type { Metadata } from "next"
import Link from "next/link"
import { notFound } from "next/navigation"
import { Suspense } from "react"
import { Contact, Pencil, Plus, Truck, Users } from "lucide-react"
import { z } from "zod"
import { CreatedAt } from "@/components/layout/created-at"
import { PageBreadcrumb } from "@/components/layout/page-breadcrumb"
import { PageHeader } from "@/components/layout/page-header"
import { PageSkeleton } from "@/components/layout/page-skeleton"
import { RecordTabs } from "@/components/layout/record-tabs"
import { SectionCard } from "@/components/layout/section-card"
import { UrlDialog } from "@/components/layout/url-dialog"
import { VipBadge } from "@/components/layout/vip-badge"
import { Button } from "@/components/ui/button"
import { RecordHistory } from "@/features/audit/record-history"
import { ContactsTable } from "@/features/customers/components/contacts-table"
import { CustomerForm } from "@/features/customers/components/customer-form"
import { DeleteCustomerButton } from "@/features/customers/components/delete-customer-button"
import { VehicleForm } from "@/features/customers/components/vehicle-form"
import { VehiclesTable } from "@/features/customers/components/vehicles-table"
import { VipSwitch } from "@/features/customers/components/vip-switch"
import { getCustomer } from "@/features/customers/customers.queries"
import { listBrandChoices } from "@/features/vehicle-brands/vehicle-brands.queries"
import { listTypeChoices } from "@/features/vehicle-types/vehicle-types.queries"
import { can, rolesFor } from "@/lib/dal/permissions"
import { requireRole } from "@/lib/dal/user"
import { firstParam, oneOf } from "@/lib/search-params"

export const metadata: Metadata = { title: "Customer" }

function Detail({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <dt className="text-sm font-semibold text-primary">{label}</dt>
      <dd className="text-sm">{children || "—"}</dd>
    </div>
  )
}

async function CustomerContent({ params, searchParams }: PageProps<"/customers/[id]">) {
  const user = await requireRole(rolesFor("customers.view"))
  const id = z.uuid().safeParse((await params).id)
  if (!id.success) notFound()
  const customer = await getCustomer(id.data)
  if (!customer) notFound()

  const sp = await searchParams
  const tab = oneOf(sp.tab, ["history"] as const)
  const base = `/customers/${customer.id}`
  const canEdit = can(user.role, "customers.edit")
  const canDelete = can(user.role, "customers.delete")
  const canVip = can(user.role, "customers.vip")

  // The windows live in the URL: ?edit=1 edits the customer, ?vehicle=new adds a vehicle, ?vehicle=<id> edits one.
  const editOpen = canEdit && tab !== "history" && firstParam(sp.edit) === "1"
  const vehicleParam = canEdit && tab !== "history" ? firstParam(sp.vehicle) : undefined
  const editingVehicle = vehicleParam && vehicleParam !== "new" ? customer.vehicles.find((v) => v.id === vehicleParam) : undefined
  const vehicleOpen = vehicleParam === "new" || Boolean(editingVehicle)
  const [brands, types] = vehicleOpen ? await Promise.all([listBrandChoices(), listTypeChoices()]) : [[], []]

  return (
    <>
      <PageBreadcrumb items={[{ label: "Customers", href: "/customers" }, { label: customer.name }]} />
      <PageHeader
        title={customer.name}
        description="Contact details, vehicles and every change made to this customer."
        actions={
          <>
            {canVip ? <VipSwitch id={customer.id} isVip={customer.isVip} /> : customer.isVip ? <VipBadge /> : null}
            {canEdit ? (
              <Button asChild variant="outline">
                <Link href={`${base}?edit=1`} scroll={false}><Pencil /> Edit</Link>
              </Button>
            ) : null}
            {canDelete ? <DeleteCustomerButton id={customer.id} name={customer.name} /> : null}
          </>
        }
      />
      <RecordTabs
        tabs={[
          { label: "Details", href: base, active: tab !== "history" },
          { label: "History", href: `${base}?tab=history`, active: tab === "history" },
        ]}
      />
      {tab === "history" ? (
        <Suspense fallback={<PageSkeleton />}>
          <RecordHistory tableName="customers" recordId={customer.id} childLabels={{ customer_contacts: "Contact", vehicles: "Vehicle" }} />
        </Suspense>
      ) : (
        <div className="space-y-6">
          <SectionCard title="Customer details" icon={Contact}>
            <dl className="grid gap-4 sm:grid-cols-2">
              <Detail label="TIN number">{customer.tin}</Detail>
              <Detail label="Phone">{customer.phone}</Detail>
              <Detail label="Email">{customer.email}</Detail>
              <Detail label="Address">{customer.address}</Detail>
              <Detail label="Created"><CreatedAt value={customer.createdAt} /></Detail>
            </dl>
          </SectionCard>

          <SectionCard title={`Contact persons (${customer.contacts.length})`} icon={Users}>
            <ContactsTable rows={customer.contacts} />
          </SectionCard>

          <SectionCard
            title={`Vehicles (${customer.vehicles.length})`}
            icon={Truck}
            actions={
              canEdit ? (
                <Button asChild variant="secondary">
                  <Link href={`${base}?vehicle=new`} scroll={false}><Plus /> Add vehicle</Link>
                </Button>
              ) : null
            }
          >
            <VehiclesTable rows={customer.vehicles} baseHref={base} canEdit={canEdit} canDelete={canDelete} />
          </SectionCard>
        </div>
      )}

      {canEdit ? (
        <>
          <UrlDialog open={editOpen} closeHref={base} title="Edit customer" description="Change the contact details. Your changes are recorded in the History.">
            {editOpen ? <CustomerForm customer={customer} canSetVip={canVip} cancelHref={base} /> : null}
          </UrlDialog>
          <UrlDialog
            open={vehicleOpen}
            closeHref={base}
            title={editingVehicle ? "Edit vehicle" : "Add vehicle"}
            description={`For ${customer.name}.`}
          >
            {vehicleOpen ? <VehicleForm key={editingVehicle?.id ?? "new"} customerId={customer.id} vehicle={editingVehicle} brands={brands} types={types} cancelHref={base} /> : null}
          </UrlDialog>
        </>
      ) : null}
    </>
  )
}

export default function CustomerPage(props: PageProps<"/customers/[id]">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <CustomerContent {...props} />
    </Suspense>
  )
}
