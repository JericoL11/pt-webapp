import { z } from "zod"
import { MONEY_PATTERN, optionalText, text } from "@/lib/zod-fields"

const MAX_AMOUNT = 9_999_999_999.99

export const EXPENSE_CATEGORIES = ["parts", "fuel", "meals", "transportation", "tools", "outsourced", "overtime", "daily_rate", "other"] as const
export type ExpenseCategory = (typeof EXPENSE_CATEGORIES)[number]

/** What a person can choose on the form: the daily rate is added by the app when a mechanic is scheduled. */
export const FORM_CATEGORIES = EXPENSE_CATEGORIES.filter((c) => c !== "daily_rate")

/** The words people see for each category. */
export const CATEGORY_LABELS: Record<ExpenseCategory, string> = {
  parts: "Parts",
  fuel: "Fuel",
  meals: "Meals",
  transportation: "Transportation",
  tools: "Tools",
  outsourced: "Outsourced work",
  overtime: "Overtime",
  daily_rate: "Daily rate",
  other: "Other",
}

/** Overtime pay: one day is 8 hours, and an overtime hour earns a quarter more. The database works out the saved amount the same way. */
export const OVERTIME = { hoursPerDay: 8, premium: 1.25, maxHours: 24 } as const
export const overtimeAmount = (dailyRate: number, hours: number) => Math.round((dailyRate / OVERTIME.hoursPerDay) * hours * OVERTIME.premium * 100 + 1e-7) / 100

/** Add or edit an expense: the form input, validated on the server. Status is never a form field. */
export const expenseSchema = z.object({
  /** Blank means shop overhead (not tied to a repair order). */
  repairOrderId: z.union([z.literal(""), z.uuid()]).transform((v) => (v === "" ? null : v)),
  expenseDate: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/, "Choose the date."),
  category: z.enum(FORM_CATEGORIES, "Choose the category."),
  /** Not typed for overtime: the database works it out from the mechanic's daily rate and the hours. */
  amount: z.string().trim(),
  mechanicId: z.string().trim(),
  hours: z.string().trim(),
  description: optionalText(300),
}).superRefine((data, ctx) => {
  // "Other" is a catch-all, so the person must say what the expense is (it shows under the category in every list).
  if (data.category === "other" && !data.description) ctx.addIssue({ code: "custom", path: ["description"], message: "Say what this expense is." })
  if (data.category === "overtime") {
    if (!z.uuid().safeParse(data.mechanicId).success) ctx.addIssue({ code: "custom", path: ["mechanicId"], message: "Choose the mechanic." })
    if (!(MONEY_PATTERN.test(data.hours) && Number(data.hours) > 0 && Number(data.hours) <= OVERTIME.maxHours)) {
      ctx.addIssue({ code: "custom", path: ["hours"], message: "Enter the overtime hours, above 0 and at most 24, like 2 or 1.5." })
    }
  } else if (!(MONEY_PATTERN.test(data.amount) && Number(data.amount) > 0 && Number(data.amount) <= MAX_AMOUNT)) {
    ctx.addIssue({ code: "custom", path: ["amount"], message: "Enter an amount above zero, in numbers only." })
  }
}).transform((data) => ({ ...data, amount: Math.round(Number(data.amount) * 100) / 100, hours: Number(data.hours) }))
export type ExpenseInput = z.infer<typeof expenseSchema>

/** Cancel needs a reason. */
export const cancelReasonSchema = text(300).min(1, "Write why it is cancelled.")

/** Receipt files: what the bucket and the database accept. The same numbers are enforced in the migration. */
export const ATTACHMENT_LIMITS = {
  maxFiles: 5,
  maxBytes: 5 * 1024 * 1024,
  types: ["image/jpeg", "image/png", "image/webp", "application/pdf"],
} as const

/** A file the browser has already uploaded to the expense's folder; the server records it. */
export const attachmentSchema = z.object({
  path: z.string().max(300),
  fileName: z.string().trim().min(1).max(200),
  contentType: z.enum(ATTACHMENT_LIMITS.types),
  sizeBytes: z.number().int().positive().max(ATTACHMENT_LIMITS.maxBytes),
})
export type AttachmentInput = z.infer<typeof attachmentSchema>
