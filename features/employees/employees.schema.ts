import { z } from "zod"
import { USERNAME_PATTERN } from "@/lib/auth/username"
import { ALL_ROLE_VALUES, ROLE_VALUES } from "@/lib/auth/roles"
import { optionalEmail, optionalPhone, optionalText, text } from "@/lib/zod-fields"

const employeeFields = {
  firstName: text(80).min(1, "Enter the first name."),
  lastName: text(80).min(1, "Enter the last name."),
  jobTitle: optionalText(120),
  phone: optionalPhone,
  email: optionalEmail,
  /** A real person, or a system account (a login for running the app, never scheduled). */
  accountType: z.enum(["user", "system"]),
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
  /** Set when the employee was saved but the login could not be created. */
  loginProblem?: string
}

/** Adding a login to an employee who was registered without one. */
export const addLoginSchema = z.object({
  employeeId: z.uuid(),
  username: z.string().trim().regex(USERNAME_PATTERN, "Use 3 to 30 letters, numbers, dots, dashes or underscores."),
  /** Only sent when the employee has no email yet: saved on the employee so a password reset link can reach them. */
  email: optionalEmail,
  /** An office role, or "mechanic" for a mechanic or helper (the action checks it matches the employee). */
  role: z.enum(ALL_ROLE_VALUES, { error: "Choose a role." }),
})

/** What the Login section shows after a successful save. */
export type AddedLogin = {
  username: string
  /** Shown once to the Admin, never stored. */
  temporaryPassword: string
}
