import { z } from "zod"
import { MONEY_PATTERN, optionalText, text } from "@/lib/zod-fields"

const MAX_AMOUNT = 9_999_999_999.99

/** An amount in pesos from a text box. Blank means 0 (for charges); at most 2 decimals are kept. */
const chargeAmount = z
  .string()
  .trim()
  .refine((v) => v === "" || (MONEY_PATTERN.test(v) && Number(v) <= MAX_AMOUNT), "Enter an amount in numbers only, or leave it blank.")
  .transform((v) => (v === "" ? 0 : Math.round(Number(v) * 100) / 100))

const requiredDate = (message: string) => z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/, message)

/** Add or edit a repair order: the form input, validated on the server. Status and payment status are never form fields. */
export const repairOrderSchema = z.object({
  customerId: z.uuid("Choose the customer."),
  /** Blank means no vehicle chosen yet. The database checks that the vehicle belongs to the customer. */
  vehicleId: z.union([z.literal(""), z.uuid()]).transform((v) => (v === "" ? null : v)),
  roDate: requiredDate("Choose the date."),
  /** The RO number from the paper repair order. The database checks that no other live order uses it. */
  roNo: text(40).min(1, "Enter the RO number."),
  docNo: optionalText(60),
  reportedProblem: optionalText(1000),
  scopeOfRepair: optionalText(1000),
  isWarranty: z.boolean(),
  laborCharge: chargeAmount,
  mobilization: chargeAmount,
  miscellaneous: chargeAmount,
  /** Only read for roles that may see costs (Admin, Manager, Service Admin); null for everyone else. */
  mechanicOvertime: chargeAmount.nullable(),
  remarks: optionalText(1000),
})
export type RepairOrderInput = z.infer<typeof repairOrderSchema>

/** Record a payment on a repair order. */
export const paymentSchema = z.object({
  repairOrderId: z.uuid(),
  paidOn: requiredDate("Choose the date."),
  amount: z
    .string()
    .trim()
    .refine((v) => MONEY_PATTERN.test(v) && Number(v) > 0 && Number(v) <= MAX_AMOUNT, "Enter an amount above zero, in numbers only.")
    .transform((v) => Math.round(Number(v) * 100) / 100),
  reference: optionalText(80),
  notes: optionalText(300),
})
export type PaymentInput = z.infer<typeof paymentSchema>

/** Cancel needs a reason. */
export const cancelReasonSchema = text(300).min(1, "Write why it is cancelled.")
