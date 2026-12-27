import { z } from "zod"

/**
 * The changes made to existing features, for the walkthrough with the client (Administration > System updates). Kept in code so
 * it cannot be edited in the app. Add a row with each change to an existing feature (not for a new module or invisible work), and
 * add `.map(released(date))` to them when they are released to main. `suggestion` is the client's own words; null for what came up during testing.
 */
export type SystemUpdate = {
  id: string
  date: string
  module: string
  suggestion: string | null
  done: string
  /** The page where the change can be shown. */
  href: string
  releasedOn: string | null
}

export const NOT_FROM_LIST = "Added during testing"

const row = (id: string, module: string, suggestion: string | null, done: string, href: string): SystemUpdate =>
  ({ id, date: "2026-12-27", module, suggestion, done, href, releasedOn: null })

/** Marks the rows of one release with its date. */
const released = (on: string) => (u: SystemUpdate): SystemUpdate => ({ ...u, releasedOn: on })

export const SYSTEM_UPDATES: SystemUpdate[] = [
  ...[
  row("excel-spinner", "Reports", "When downloading the reports' Excel, add a loading spinner.",
    "The button shows a spinner and “Preparing…” until the file is ready, and says so if it fails.", "/reports"),
  row("contacts", "Customers", "The contact person must be 1 to many: position (CEO, Accounting and Others, added manually), contact person, phone number.",
    "A customer can have several contact persons, one of them the main contact.", "/customers"),
  row("tin", "Customers", "Add TIN number column (user will input it manually).",
    "A TIN number field, shown on the customer and found by the search.", "/customers"),
  row("engine", "Vehicles", "Add engine number and it should be the same row with Chassis.",
    "Engine number beside Chassis number, and searchable.", "/customers"),
  row("purchase", "Vehicles", "Change the Warranty Unit column name into Date of Purchase (Warranty).",
    "Date of purchase was added.", "/customers"),
  row("types", "Vehicles", "Add a submenu for vehicle type (the flow must be the same as Brands).",
    "Vehicles > Vehicle types, working like Brands.", "/vehicles/types"),
  row("overtime-move", "Repair orders", "Move the mechanic overtime and rate in Expenses (in RO details).",
    "Mechanic overtime (cost) is shown in the order's Expenses section.", "/repair-orders"),
  row("daily-rate", "Repair orders", "After create, add the daily rate of the mechanic in expense table automatically.",
    "Scheduling a mechanic adds the daily rate as a pending expense, shared by hours; unused hours go to shop overhead.", "/repair-orders"),
  row("discount", "Repair orders", "In payment add a discount by %.",
    "Add discount in Payments: a percent off all charges, with the new total and balance shown first.", "/repair-orders"),
  row("labor", "Repair orders", "Add a labor charge button in charges table, same flow as adding expenses.",
    "Add labor charge in Charges; each charge is listed and added to the total.", "/repair-orders"),
  row("expense-paid", "Expenses", "Expenses cannot be completed if the payment is not settled yet.",
    "Complete is greyed out until the repair order is fully paid.", "/repair-orders"),

  row("contact-badge", "Customers", null, "The main contact has a blue badge.", "/customers"),
  row("type-delete", "Vehicles", null, "A vehicle type that no vehicle uses can be deleted.", "/vehicles/types"),
  row("brand-edit", "Vehicles", null, "Brands and vehicle types are edited in a window on their details page; the pencil in the list opens it.", "/vehicles/brands"),
  row("mechanic-login", "Mechanics", null, "Logins are added only in Login requests; the Login section left the mechanic's edit page.", "/mechanics"),
  row("overtime-name", "Expenses", null, "Overtime shows the mechanic's name, with one overtime record per mechanic on a repair order.", "/expenses"),
  row("overtime-help", "Expenses", null, "A “?” beside Overtime explains how it is worked out.", "/expenses"),
  row("finished-orders", "Expenses", null, "No new expense can be added to a completed or cancelled repair order.", "/expenses"),
  row("expense-totals", "Repair orders", null, "The Expenses section shows the pending amount and lists pending expenses first.", "/repair-orders"),
  row("warranty-radio", "Vehicles", "Remove the warranty months and use a toggle like VIP customer.",
    "Warranty is one “With warranty” switch; the months and the end date are gone, and repair orders follow the switch.", "/customers"),
  row("list-delete", "Vehicles", "In vehicle types and brands, add the delete icon in the list also.",
    "A delete icon in both lists; it is greyed out while vehicles use the brand or type.", "/vehicles/brands"),
  row("charge-types", "Repair orders", "Change the labor charge into Add charges, with types Spare parts and Labor, in separate tables.",
    "Add charges asks for the type; spare parts (with a quantity and price each) are listed on the left and labor on the right, and reports keep them apart.", "/repair-orders"),
  row("vat", "Repair orders", "Add VAT for spare parts and labor charge, optional with a toggle.",
    "A switch in Charges adds 12% VAT on spare parts and labor, after any discount.", "/repair-orders"),
].map(released("2026-12-27")),
  row("report-help", "Reports", null, "A “?” on each headline figure of the reports explains what it means.", "/reports"),
]

/** A real calendar day (2026-02-30 is not), else undefined. */
const day = (value: string | null | undefined) => (value && z.iso.date().safeParse(value).success ? value : undefined)

/** The chosen days from the address: both or none, swapped when typed the wrong way round. */
export function dateRange(from: string | null | undefined, to: string | null | undefined) {
  const [a, b] = [day(from), day(to)]
  const [first, last] = a && b ? [a, b].sort() : [undefined, undefined]
  return { from: first, to: last }
}

/** The changes dated within the range; all of them when no range is chosen. */
export const updatesBetween = ({ from, to }: { from?: string; to?: string }) =>
  SYSTEM_UPDATES.filter((u) => (!from || u.date >= from) && (!to || u.date <= to))
