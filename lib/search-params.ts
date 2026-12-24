/** One value from a searchParams entry (a repeated ?x=1&x=2 gives the first). */
export function firstParam(value: string | string[] | undefined): string | undefined {
  const v = Array.isArray(value) ? value[0] : value
  return v === undefined || v === "" ? undefined : v
}

/** Rows shown at first, and added each time the list asks for more. */
export const LIST_PAGE_SIZE = 20
/** Most rows a list will ever load; the lists read at most this many from the database. */
export const LIST_MAX_ROWS = 500

/** How many rows to show (?limit=40): at least one page, at most LIST_MAX_ROWS. */
export function limitParam(value: string | string[] | undefined): number {
  const n = Number(firstParam(value))
  return Number.isInteger(n) ? Math.min(Math.max(n, LIST_PAGE_SIZE), LIST_MAX_ROWS) : LIST_PAGE_SIZE
}

/** Builds "/path?x=1&limit=40" from the active filters, leaving out empty values. */
export function listHref(path: string, params: Record<string, string | undefined>, limit?: number) {
  const search = new URLSearchParams()
  for (const [key, value] of Object.entries(params)) if (value) search.set(key, value)
  if (limit && limit > LIST_PAGE_SIZE) search.set("limit", String(Math.min(limit, LIST_MAX_ROWS)))
  const query = search.toString()
  return query ? `${path}?${query}` : path
}

/** How many times each value appears: ["pending", "done", "pending"] gives { pending: 2, done: 1 }. For the status cards of a list. */
export function countBy(values: readonly string[]): Record<string, number> {
  const counts: Record<string, number> = {}
  for (const v of values) counts[v] = (counts[v] ?? 0) + 1
  return counts
}

/** The value if it is one of the allowed ones, else undefined. */
export function oneOf<T extends string>(value: string | string[] | undefined, allowed: readonly T[]): T | undefined {
  const v = firstParam(value)
  return v && (allowed as readonly string[]).includes(v) ? (v as T) : undefined
}

/** Rows-per-page choices of every list table. */
export const PAGE_SIZES = [10, 20, 50, 100] as const

/** Where a list paged on the server is: its search, chosen status card, page (from 1), rows per page and sorted column. */
export type ListParams = { q: string; card: string; page: number; size: number; sort?: string; desc: boolean }

/**
 * Reads a server-paged list's place from the URL: `?q=` search, `?status=` card, `?page=`, `?size=`, `?sort=<column id>&dir=asc|desc`.
 * Anything unknown falls back to the default (first page, 20 rows, newest first), so a hand-edited URL never breaks the page.
 */
export function listParams(sp: Record<string, string | string[] | undefined>, opts: { cards: readonly string[]; sortable: readonly string[] }): ListParams {
  const page = Number(firstParam(sp.page))
  const size = Number(firstParam(sp.size))
  return {
    q: (firstParam(sp.q) ?? "").slice(0, 100),
    card: oneOf(sp.status, opts.cards) ?? "",
    page: Number.isInteger(page) && page > 0 ? page : 1,
    size: (PAGE_SIZES as readonly number[]).includes(size) ? size : LIST_PAGE_SIZE,
    sort: oneOf(sp.sort, opts.sortable),
    desc: firstParam(sp.dir) === "desc",
  }
}

/** The URL of a server-paged list at the given place, leaving out the defaults: "/repair-orders?status=pending&page=2". */
export function listParamsHref(path: string, p: ListParams) {
  return listHref(path, {
    q: p.q.trim() || undefined,
    status: p.card || undefined,
    page: p.page > 1 ? String(p.page) : undefined,
    size: p.size !== LIST_PAGE_SIZE ? String(p.size) : undefined,
    sort: p.sort,
    dir: p.sort ? (p.desc ? "desc" : "asc") : undefined,
  })
}

/** The words of a search, each made safe for a SQL `ilike` pattern (`%` and `_` match themselves). */
export function searchWords(q: string) {
  return q.toLowerCase().split(/\s+/).filter(Boolean).slice(0, 8).map((w) => `%${w.replace(/[\\%_]/g, (c) => `\\${c}`)}%`)
}
