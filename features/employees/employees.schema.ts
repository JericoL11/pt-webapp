import { z } from "zod"
import { USERNAME_PATTERN } from "@/lib/auth/username"
import { ROLE_VALUES } from "@/lib/auth/roles"

const text = (max: number) => z.string().trim().max(max, `Use at most ${max} characters.`)
const optionalText = (max: number) => text(max).transform((v) => (v === "" ? null : v))

const employeeFields = {
  firstName: text(80).min(1, "Enter the first name."),
  lastName: text(80).min(1, "Enter the last name."),
  jobTitle: optionalText(120),
  phone: optionalText(40),
  email: z
    .string()
    .trim()
    .max(254, "Use at most 254 characters.")
    .refine((v) => v === "" || z.email().safeParse(v).success, "Enter a valid email address.")
    .transform((v) => (v === "" ? null : v.toLowerCase())),
  hireDate: z
    .string()
    .trim()
    .refine((v) => v === "" || /^\d{4}-\d{2}-\d{2}$/.test(v), "Use a valid date.")
    .transform((v) => (v === "" ? null : v)),
  dailyRate: z
    .string()
    .trim()
    .refine((v) => v === "" || (Number.isFinite(Number(v)) && Number(v) >= 0), "Enter a number, or leave it blank.")
    .transform((v) => (v === "" ? null : Number(v))),
}

export const registerEmployeeSchema = z
  .object({
    ...employeeFields,
    createLogin: z.boolean(),
    username: z.string().trim(),
    role: z.string(),
  })
  .superRefine((value, ctx) => {
    if (!value.createLogin) return
    if (!USERNAME_PATTERN.test(value.username)) {
      ctx.addIssue({
        code: "custom",
        path: ["username"],
        message: "Use 3 to 30 letters, numbers, dots, dashes or underscores.",
      })
    }
    if (!(ROLE_VALUES as readonly string[]).includes(value.role)) {
      ctx.addIssue({ code: "custom", path: ["role"], message: "Choose a role." })
    }
  })
export type RegisterEmployeeInput = z.infer<typeof registerEmployeeSchema>

export const updateEmployeeSchema = z.object({
  ...employeeFields,
  isActive: z.boolean(),
})
export type UpdateEmployeeInput = z.infer<typeof updateEmployeeSchema>

/** What the registration form shows after a successful save. */
export type RegisteredEmployee = {
  employeeId: string
  employeeNo: string
  fullName: string
  username: string | null
  /** Shown once to the Admin, never stored. Null when no login was created. */
  temporaryPassword: string | null
}
