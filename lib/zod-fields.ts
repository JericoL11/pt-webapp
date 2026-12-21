import { z } from "zod"

/** Trimmed text with a maximum length. Blank stays "" (required fields add .min(1, "…")). */
export const text = (max: number) => z.string().trim().max(max, `Use at most ${max} characters.`)

/** Trimmed text where blank means "not given": saved as null. */
export const optionalText = (max: number) => text(max).transform((v) => (v === "" ? null : v))

/** A date from <input type="date"> (yyyy-mm-dd), or blank for null. */
export const optionalDate = z
  .string()
  .trim()
  .refine((v) => v === "" || /^\d{4}-\d{2}-\d{2}$/.test(v), "Use a valid date.")
  .transform((v) => (v === "" ? null : v))

/** A non-negative amount, or blank for null. */
export const optionalMoney = z
  .string()
  .trim()
  .refine((v) => v === "" || (Number.isFinite(Number(v)) && Number(v) >= 0), "Enter a number, or leave it blank.")
  .transform((v) => (v === "" ? null : Number(v)))
