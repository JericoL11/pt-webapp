import { z } from "zod"
import { optionalDate, optionalPhone, optionalText, text } from "@/lib/zod-fields"

const email = optionalText(160).refine(
  (value) => value === null || z.email().safeParse(value).success,
  "Enter a valid email address."
)

/** One contact person of a customer. `id` is blank for a new one. */
export const contactSchema = z.object({
  id: z.union([z.literal(""), z.uuid()]),
  position: optionalText(60),
  name: text(120).min(1, "Enter the contact person's name."),
  phone: optionalPhone,
  isMain: z.boolean(),
})

/** Add or edit a customer: the form input, validated on the server. */
export const customerSchema = z.object({
  name: text(120).min(1, "Enter the customer name."),
  tin: optionalText(30),
  contacts: z.array(contactSchema).max(30, "A customer can have at most 30 contacts."),
  phone: optionalPhone,
  email,
  address: optionalText(300),
  /** Only used when the person may set VIP (Admin, Service Admin); the server checks the role and the database checks again. */
  isVip: z.boolean(),
})
export type CustomerInput = z.infer<typeof customerSchema>

/** Add or edit a vehicle of a customer. At least one identifier is needed so the unit can be told apart. */
export const vehicleSchema = z
  .object({
    customerId: z.uuid(),
    typeId: z.union([z.literal(""), z.uuid()], { error: "Choose a type from the list." }).transform((v) => v || null),
    brandId: z.union([z.literal(""), z.uuid()], { error: "Choose a brand from the list." }).transform((v) => v || null),
    makeModel: optionalText(120),
    plateNo: optionalText(30),
    chassisNo: optionalText(60),
    serialNo: optionalText(60),
    engineNo: optionalText(60),
    purchaseDate: optionalDate,
    warrantyMonths: z
      .string()
      .trim()
      .refine((v) => v === "" || (/^\d+$/.test(v) && Number(v) >= 1 && Number(v) <= 600), "Enter a number of months from 1 to 600, or leave it blank.")
      .transform((v) => (v === "" ? null : Number(v))),
    warrantyUntil: optionalDate,
    notes: optionalText(500),
  })
  .refine((v) => Boolean(v.plateNo || v.chassisNo || v.serialNo), {
    message: "Enter a plate, chassis or serial number.",
    path: ["plateNo"],
  })
export type VehicleInput = z.infer<typeof vehicleSchema>

/** What a person calls a vehicle: its plate, else its chassis or serial number. */
export function vehicleLabel(v: { plateNo: string | null; chassisNo: string | null; serialNo: string | null }) {
  return v.plateNo ?? v.chassisNo ?? v.serialNo ?? "The vehicle"
}

/** The last day of a warranty that runs `months` from the purchase date, or "" when either is missing. 31 Jan + 1 month is the end of February. */
export function warrantyEnd(purchaseDate: string, months: string) {
  const n = Number(months)
  if (!/^\d{4}-\d{2}-\d{2}$/.test(purchaseDate) || !Number.isInteger(n) || n < 1 || n > 600) return ""
  const [y, m, d] = purchaseDate.split("-").map(Number)
  const lastDay = new Date(Date.UTC(y, m - 1 + n + 1, 0))
  return new Date(Date.UTC(lastDay.getUTCFullYear(), lastDay.getUTCMonth(), Math.min(d, lastDay.getUTCDate()))).toISOString().slice(0, 10)
}
