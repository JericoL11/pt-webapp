import { z } from "zod"
import { MONEY_PATTERN, optionalText, text } from "@/lib/zod-fields"

const MAX_AMOUNT = 9_999_999_999.99

export const EXPENSE_CATEGORIES = ["parts", "fuel", "meals", "transportation", "tools", "outsourced", "overtime", "other"] as const
export type ExpenseCategory = (typeof EXPENSE_CATEGORIES)[number]

/** The words people see for each category. */
export const CATEGORY_LABELS: Record<ExpenseCategory, string> = {
  parts: "Parts",
  fuel: "Fuel",
  meals: "Meals",
  transportation: "Transportation",
  tools: "Tools",
  outsourced: "Outsourced work",
  overtime: "Overtime",
  other: "Other",
}

/** Add or edit an expense: the form input, validated on the server. Status is never a form field. */
export const expenseSchema = z.object({
  /** Blank means shop overhead (not tied to a repair order). */
  repairOrderId: z.union([z.literal(""), z.uuid()]).transform((v) => (v === "" ? null : v)),
  expenseDate: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/, "Choose the date."),
  category: z.enum(EXPENSE_CATEGORIES, "Choose the category."),
  amount: z
    .string()
    .trim()
    .refine((v) => MONEY_PATTERN.test(v) && Number(v) > 0 && Number(v) <= MAX_AMOUNT, "Enter an amount above zero, in numbers only.")
    .transform((v) => Math.round(Number(v) * 100) / 100),
  description: optionalText(300),
}).superRefine((data, ctx) => {
  // "Other" is a catch-all, so the person must say what the expense is (it shows under the category in every list).
  if (data.category === "other" && !data.description) ctx.addIssue({ code: "custom", path: ["description"], message: "Say what this expense is." })
})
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
