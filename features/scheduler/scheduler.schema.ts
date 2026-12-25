import { z } from "zod"
import { optionalText, text } from "@/lib/zod-fields"
import { timeLabel } from "./week"

/** Start and end times are chosen from half-hour steps between 5:00 AM and 9:30 PM. */
export const TIME_SLOTS: string[] = Array.from({ length: 34 }, (_, i) => {
  const minutes = 5 * 60 + i * 30
  return `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`
})
export const TIME_OPTIONS = TIME_SLOTS.map((value) => ({ value, label: timeLabel(value) }))

const time = z
  .string()
  .trim()
  .refine((v) => v === "" || TIME_SLOTS.includes(v), "Choose a time from the list.")
  .transform((v) => (v === "" ? null : v))

const fields = {
  taskDate: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/, "Choose the date."),
  startTime: time,
  endTime: time,
  /** What the task is for: a repair order, or a simple schedule or appointment (then it is never tied to an order). */
  kind: z.enum(["repair_order", "other"]),
  /** Used only when kind is "repair_order". */
  repairOrderId: z.union([z.literal(""), z.uuid()]).transform((v) => (v === "" ? null : v)),
  /** Optional, and only for a simple schedule or appointment: a repair order task takes its customer from the order. */
  customerId: z.union([z.literal(""), z.uuid()]).optional().transform((v) => v || null),
  title: text(120).min(1, "Write what the task is."),
  location: optionalText(120),
  notes: optionalText(1000),
}

function timesInOrder(data: { startTime: string | null; endTime: string | null; kind: "repair_order" | "other"; repairOrderId: string | null }, ctx: z.RefinementCtx) {
  if (data.kind === "repair_order" && !data.repairOrderId) ctx.addIssue({ code: "custom", path: ["repairOrderId"], message: "Choose the repair order." })
  if (data.endTime && !data.startTime) ctx.addIssue({ code: "custom", path: ["startTime"], message: "Choose the start time too." })
  else if (data.startTime && data.endTime && data.endTime <= data.startTime) ctx.addIssue({ code: "custom", path: ["endTime"], message: "The end must be after the start." })
}

/** Add a task: one task is made for each chosen employee. Status is never a form field; a new task is always pending. */
export const createTaskSchema = z
  .object({ ...fields, employeeIds: z.array(z.uuid()).min(1, "Choose at least one employee.").max(50, "Choose at most 50 employees at a time.") })
  .superRefine(timesInOrder)
export type CreateTaskInput = z.infer<typeof createTaskSchema>

/** Edit one task. */
export const updateTaskSchema = z.object({ ...fields, employeeId: z.uuid("Choose the employee.") }).superRefine(timesInOrder)
export type UpdateTaskInput = z.infer<typeof updateTaskSchema>

/** The repair order a task belongs to: only when it is for a repair order. */
export const orderOf = (input: { kind: "repair_order" | "other"; repairOrderId: string | null }) => (input.kind === "repair_order" ? input.repairOrderId : null)

/** A task's own customer: only when it is not for a repair order. */
export const customerOf = (input: { kind: "repair_order" | "other"; customerId: string | null }) => (input.kind === "other" ? input.customerId : null)

/** Cancel needs a reason. */
export const cancelReasonSchema = text(300).min(1, "Write why it is cancelled.")
