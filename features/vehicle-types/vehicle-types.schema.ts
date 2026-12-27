import { z } from "zod"
import { text } from "@/lib/zod-fields"

const name = text(60).min(1, "Enter the type name.")

/** Add a vehicle type: the form input, validated on the server. */
export const createTypeSchema = z.object({ name })

/** Edit one: the name and the Active switch. */
export const updateTypeSchema = z.object({ name, isActive: z.boolean() })
