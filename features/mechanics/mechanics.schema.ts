import { z } from "zod"
import type { Database } from "@/lib/supabase/database.types"
import { optionalEmail, optionalMoney, optionalPhone, text } from "@/lib/zod-fields"

export type FieldPosition = Database["public"]["Enums"]["field_position"]

export const POSITION_VALUES = ["mechanic", "senior_mechanic", "helper"] as const satisfies readonly FieldPosition[]

export const POSITION_LABELS: Record<FieldPosition, string> = {
  mechanic: "Mechanic",
  senior_mechanic: "Senior mechanic",
  helper: "Helper",
}

export const POSITION_HELP: Record<FieldPosition, string> = {
  mechanic: "Repairs and services trucks and equipment.",
  senior_mechanic: "Leads repairs and checks the work of others.",
  helper: "Assists mechanics on repairs.",
}

/** The most a day can cost: far above any real rate, so a slip of the keyboard is caught. */
const MAX_DAILY_RATE = 100_000

const mechanicFields = {
  firstName: text(80).min(1, "Enter the first name."),
  lastName: text(80).min(1, "Enter the last name."),
  position: z.enum(POSITION_VALUES, { error: "Choose a position." }),
  phone: optionalPhone,
  email: optionalEmail,
  dailyRate: optionalMoney.refine((v) => v === null || v <= MAX_DAILY_RATE, "This rate is too high. Check the amount."),
}

/** Add a mechanic or helper: the form input, validated on the server. */
export const createMechanicSchema = z.object(mechanicFields)
export type CreateMechanicInput = z.infer<typeof createMechanicSchema>

/** Edit one: the same fields plus the Active switch. */
export const updateMechanicSchema = z.object({ ...mechanicFields, isActive: z.boolean() })
export type UpdateMechanicInput = z.infer<typeof updateMechanicSchema>
