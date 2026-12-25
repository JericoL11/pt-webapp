import { z } from "zod"
import { text } from "@/lib/zod-fields"

const name = text(60).min(1, "Enter the brand name.")

/** Add a vehicle brand: the form input, validated on the server. */
export const createBrandSchema = z.object({ name })

/** Edit one: the name and the Active switch. */
export const updateBrandSchema = z.object({ name, isActive: z.boolean() })
