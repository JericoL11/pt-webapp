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
  /** Blank means the task is not tied to a repair order. */
  repairOrderId: z.union([z.literal(""), z.uuid()]).transform((v) => (v === "" ? null : v)),
  title: text(120).min(1, "Write what the task is."),
  location: optionalText(120),
  notes: optionalText(1000),
}

function timesInOrder(data: { startTime: string | null; endTime: string | null }, ctx: z.RefinementCtx) {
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

/** Cancel needs a reason. */
export const cancelReasonSchema = text(300).min(1, "Write why it is cancelled.")
