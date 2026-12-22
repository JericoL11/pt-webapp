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

/** Digits with at most two decimals ("1250", "1250.5", ".5"): no letters, signs, spaces or exponents ("1e3", "0x10"). */
export const MONEY_PATTERN = /^(\d+\.?\d{0,2}|\.\d{1,2})$/

/** A non-negative amount, or blank for null. */
export const optionalMoney = z
  .string()
  .trim()
  .refine((v) => v === "" || (MONEY_PATTERN.test(v) && Number.isFinite(Number(v))), "Enter an amount in numbers only, or leave it blank.")
  .transform((v) => (v === "" ? null : Number(v)))

/** A Philippine mobile number: 11 digits starting with 09 (spaces and dashes are ignored). Saved as digits only. */
export const PH_MOBILE_PATTERN = /^09\d{9}$/

/** An optional Philippine mobile number: blank becomes null, otherwise exactly 11 digits starting with 09, like 09171234567. */
export const optionalPhone = z
  .string()
  .trim()
  .transform((v) => v.replace(/[\s-]/g, ""))
  .refine((v) => v === "" || PH_MOBILE_PATTERN.test(v), "Enter an 11-digit mobile number starting with 09, like 09171234567.")
  .transform((v) => (v === "" ? null : v))

/** An optional email address: blank becomes null, otherwise a valid address in lower case. */
export const optionalEmail = z
  .string()
  .trim()
  .max(254, "Use at most 254 characters.")
  .refine((v) => v === "" || z.email().safeParse(v).success, "Enter a valid email address.")
  .transform((v) => (v === "" ? null : v.toLowerCase()))
