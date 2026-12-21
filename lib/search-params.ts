/** One value from a searchParams entry (a repeated ?x=1&x=2 gives the first). */
export function firstParam(value: string | string[] | undefined): string | undefined {
  const v = Array.isArray(value) ? value[0] : value
  return v === undefined || v === "" ? undefined : v
}

/** A positive page number, or 1. */
export function pageParam(value: string | string[] | undefined): number {
  const n = Number(firstParam(value))
  return Number.isInteger(n) && n > 0 ? n : 1
}

/** The value if it is one of the allowed ones, else undefined. */
export function oneOf<T extends string>(value: string | string[] | undefined, allowed: readonly T[]): T | undefined {
  const v = firstParam(value)
  return v && (allowed as readonly string[]).includes(v) ? (v as T) : undefined
}
