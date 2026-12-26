"use client"

import { useEffect, useMemo, useRef, useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import {
  type ColumnDef, type PaginationState, type SortingState, type VisibilityState,
  flexRender, getCoreRowModel, getPaginationRowModel, getSortedRowModel, useReactTable,
} from "@tanstack/react-table"
import { ArrowDown, ArrowUp, ArrowUpDown, ChevronLeft, ChevronRight, Columns3, Search } from "lucide-react"
import { SelectField } from "@/components/layout/select-field"
import { StatusCards } from "@/components/layout/status-cards"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu, DropdownMenuCheckboxItem, DropdownMenuContent, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { type ListParams, LIST_PAGE_SIZE, listParamsHref, PAGE_SIZES } from "@/lib/search-params"
import { cn } from "@/lib/utils"

/** One column of a `DataTableList`. */
export type DataColumn<T> = {
  /** Names the column in the URL (`?sort=date`) of a server-paged list, where the query maps it to a database column. */
  id?: string
  title: string
  /** The plain value of the cell: what it is sorted by and searched for, and what it shows when there is no `cell`. */
  value: (row: T) => string | number | null | undefined
  /** What the cell shows (links, badges, buttons). Defaults to `value`, or "—" when that is empty. */
  cell?: (row: T) => React.ReactNode
  /** Extra words the search box should find in this column, such as "VIP" or a status word (lists that search in the browser). */
  search?: (row: T) => string
  /** A number (count, money): right-aligned and sorted as a number. */
  numeric?: boolean
  /** On the header and every cell, e.g. `hidden md:table-cell` for a secondary column on a phone. Style the text itself in `cell`. */
  className?: string
  /** Click the header to sort. Default true; false for action columns. */
  sortable?: boolean
  /** Can be switched off in the Columns menu. Default true; false for the name and action columns. */
  hideable?: boolean
}

/** The status cards above a table: one card per value with its count, plus "All". */
export type TableCards<T> = {
  /** The value of a row for the cards: "pending", "active", "vip". Must match an option's `value`. */
  of: (row: T) => string
  options: readonly { value: string; label: string }[]
  allLabel?: string
}

/** What the server sends for a list it pages itself: the page's place (from the URL), the matching total and the cards' counts. */
export type ServerPaging = ListParams & {
  /** The list's path, for the URLs of the next page, search or sort: "/repair-orders". */
  path: string
  /** The page's own filters (a date range, say), kept in those URLs. */
  extra?: Record<string, string | undefined>
  /** Rows that match the search and the chosen card. */
  total: number
  /** Rows per card value that match the search (not the card), so the cards add up to "All". */
  counts: Record<string, number>
  /** False when the list has no rows at all, whatever the search: shows "No <things> yet." instead of "No <things> match." */
  any: boolean
}

type Props<T> = {
  /** Every row (lists that search in the browser), or only the current page (`server`). */
  rows: T[]
  columns: DataColumn<T>[]
  /** What the rows are, plural: "repair orders". Used in the count and the empty messages. */
  noun: string
  /** Placeholder of the search box, saying what it looks in: "Number, customer or plate". */
  searchHint?: string
  /** Shown when there are no rows at all, e.g. "Everyone has a login." Default "No <things> yet." */
  emptyText?: string
  /** Text already in the search box when the page opens, from the page's `?q=`. Browser lists only. */
  initialSearch?: string
  /** Status cards above the table. Their counts follow the search box; a click shows only that value ("All" shows every row). */
  cards?: TableCards<T>
  /** The card chosen when the page opens, from the page's `?status=`. Browser lists only. */
  initialCard?: string
  /** Set for a list the server pages (Repair orders, Expenses): search, cards, sorting and pages then change the URL and load that page. */
  server?: ServerPaging
}

const compare = (a: unknown, b: unknown) => {
  if (a === b) return 0
  if (a === null || a === undefined || a === "") return 1
  if (b === null || b === undefined || b === "") return -1
  if (typeof a === "number" && typeof b === "number") return a - b
  return String(a).localeCompare(String(b), undefined, { numeric: true, sensitivity: "base" })
}

/**
 * What a cell shows. Called as a plain function, never through flexRender: flexRender treats it as a component, and columns
 * built during render would then recreate every cell on each refresh, closing a window opened from a row.
 */
function cellContent<T>(column: DataColumn<T>, row: T): React.ReactNode {
  if (column.cell) return column.cell(row)
  const v = column.value(row)
  return v === null || v === undefined || v === "" ? "—" : String(v)
}

/**
 * Every list page's table: TanStack Table drawn with shadcn parts. A search box, status cards, sorting by column header,
 * page numbers, rows per page and a Columns menu. Two ways of loading, same look:
 * - **In the browser** (default): `rows` holds every row the role may see (up to LIST_MAX_ROWS); everything is instant.
 * - **On the server** (`server`): `rows` is one page. Each change goes into the URL (`?q=`, `?status=`, `?page=`, `?size=`,
 *   `?sort=`), the page's Server Component reads that page, and the rows fade while it loads. Back and shared links keep the place.
 * The first page is drawn on the server either way, so the table never pops in after the page loads.
 */
export function DataTableList<T>({ rows, columns, noun, searchHint, emptyText, initialSearch, cards, initialCard, server }: Props<T>) {
  const router = useRouter()
  const [loading, startTransition] = useTransition()

  // --- Search box and card: local in the browser mode, from the URL in server mode.
  const [typed, setTyped] = useState(server ? server.q : (initialSearch ?? ""))
  const [serverQ, setServerQ] = useState(server?.q)
  if (server && server.q !== serverQ) {
    // The URL changed (Back, a link): show its search in the box.
    setServerQ(server.q)
    setTyped(server.q)
  }
  const validCard = (v: string | undefined) => (cards?.options.some((o) => o.value === v) ? (v as string) : "")
  const [localCard, setLocalCard] = useState(validCard(initialCard))
  const card = server ? server.card : localCard

  const go = (next: Partial<ListParams>) => {
    if (!server) return
    const href = listParamsHref(server.path, { ...server, ...next }, server.extra)
    startTransition(() => router.push(href, { scroll: false }))
  }

  // Server mode: the search goes to the URL a moment after typing stops.
  const goRef = useRef(go)
  useEffect(() => {
    goRef.current = go
  })
  const serverSearch = server?.q
  useEffect(() => {
    if (serverSearch === undefined || typed.trim() === serverSearch.trim()) return
    const timer = setTimeout(() => goRef.current({ q: typed, page: 1 }), 350)
    return () => clearTimeout(timer)
  }, [typed, serverSearch])

  // --- Browser mode: search words, card filter and counts.
  const texts = useMemo(() => {
    const map = new Map<T, string>()
    if (server) return map
    for (const r of rows) {
      map.set(r, columns.map((c) => [c.value(r) ?? "", c.search?.(r) ?? ""].join(" ")).join(" ").toLowerCase())
    }
    return map
  }, [rows, columns, server])
  const searched = useMemo(() => {
    if (server) return rows
    const words = typed.toLowerCase().split(/\s+/).filter(Boolean)
    return words.length ? rows.filter((r) => words.every((w) => texts.get(r)!.includes(w))) : rows
  }, [rows, texts, typed, server])
  const counts = useMemo(() => {
    if (server) return server.counts
    const result: Record<string, number> = {}
    if (cards) for (const r of searched) result[cards.of(r)] = (result[cards.of(r)] ?? 0) + 1
    return result
  }, [searched, cards, server])
  const data = useMemo(() => (server || !card || !cards ? searched : searched.filter((r) => cards.of(r) === card)), [searched, card, cards, server])

  // --- The TanStack table.
  const ids = columns.map((c, i) => c.id ?? `c${i}`)
  const defs = useMemo<ColumnDef<T>[]>(
    () =>
      columns.map((c, i) => ({
        id: c.id ?? `c${i}`,
        header: c.title,
        accessorFn: (r) => c.value(r),
        enableSorting: c.sortable !== false,
        enableHiding: c.hideable !== false,
        sortingFn: (a, b, id) => compare(a.getValue(id), b.getValue(id)),
        sortDescFirst: false,
      })),
    [columns]
  )
  const [localSorting, setLocalSorting] = useState<SortingState>([])
  const [localPaging, setLocalPaging] = useState<PaginationState>({ pageIndex: 0, pageSize: LIST_PAGE_SIZE })
  const [visibility, setVisibility] = useState<VisibilityState>({})
  const sorting: SortingState = server ? (server.sort ? [{ id: server.sort, desc: server.desc }] : []) : localSorting
  const paging: PaginationState = server ? { pageIndex: server.page - 1, pageSize: server.size } : localPaging

  // Browser mode: a new search or card starts again at page 1.
  const [filterKey, setFilterKey] = useState(`${typed}|${card}`)
  if (!server && filterKey !== `${typed}|${card}`) {
    setFilterKey(`${typed}|${card}`)
    setLocalPaging((p) => ({ ...p, pageIndex: 0 }))
  }

  // TanStack returns new functions on every render by design; the React Compiler lint rule warns about that.
  // eslint-disable-next-line react-hooks/incompatible-library
  const table = useReactTable({
    data,
    columns: defs,
    state: { sorting, pagination: paging, columnVisibility: visibility },
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: server ? undefined : getSortedRowModel(),
    getPaginationRowModel: server ? undefined : getPaginationRowModel(),
    manualSorting: Boolean(server),
    manualPagination: Boolean(server),
    rowCount: server ? server.total : undefined,
    autoResetPageIndex: false,
    onColumnVisibilityChange: setVisibility,
    onSortingChange: (updater) => {
      const next = typeof updater === "function" ? updater(sorting) : updater
      if (server) go({ sort: next[0]?.id, desc: next[0]?.desc ?? false, page: 1 })
      else setLocalSorting(next)
    },
    onPaginationChange: (updater) => {
      const next = typeof updater === "function" ? updater(paging) : updater
      if (server) go({ page: next.pageIndex + 1, size: next.pageSize })
      else setLocalPaging(next)
    },
  })

  const total = server ? server.total : data.length
  const pageCount = Math.max(1, Math.ceil(total / paging.pageSize))
  const pageIndex = Math.min(paging.pageIndex, pageCount - 1)
  const first = total === 0 ? 0 : pageIndex * paging.pageSize + 1
  const last = Math.min(total, (pageIndex + 1) * paging.pageSize)
  const any = server ? server.any : rows.length > 0
  const visibleCount = table.getVisibleLeafColumns().length
  const hideable = table.getAllLeafColumns().filter((c) => c.getCanHide())

  const choose = (value: string) => {
    if (server) go({ card: value, page: 1 })
    else setLocalCard(value)
  }
  const setPage = (index: number) => table.setPageIndex(Math.max(0, Math.min(index, pageCount - 1)))

  return (
    <div className="space-y-4">
      {cards ? <StatusCards options={cards.options} counts={counts} active={card || undefined} allLabel={cards.allLabel} onSelect={choose} /> : null}

      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="grid w-full gap-1.5 sm:max-w-sm">
          <Label htmlFor={`search-${noun}`} className="text-sm font-semibold text-primary">Search</Label>
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
            <Input
              id={`search-${noun}`} type="search" value={typed} onChange={(e) => setTyped(e.target.value)}
              placeholder={searchHint ?? `Search ${noun}`} className="h-10 pl-9" autoComplete="off"
            />
          </div>
        </div>
        <div className="flex items-center gap-2">
          <SelectField
            aria-label="Rows per page" className="h-10 w-36"
            options={PAGE_SIZES.map((n) => ({ value: String(n), label: `${n} per page` }))}
            value={String(paging.pageSize)}
            onValueChange={(v) => table.setPagination({ pageIndex: 0, pageSize: Number(v) })}
          />
          {hideable.length ? (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="outline" className="h-10"><Columns3 /> Columns</Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-48">
                <DropdownMenuLabel>Show columns</DropdownMenuLabel>
                <DropdownMenuSeparator />
                {hideable.map((c) => (
                  <DropdownMenuCheckboxItem key={c.id} checked={c.getIsVisible()} onCheckedChange={(on) => c.toggleVisibility(Boolean(on))} onSelect={(e) => e.preventDefault()}>
                    {String(c.columnDef.header)}
                  </DropdownMenuCheckboxItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
          ) : null}
        </div>
      </div>

      <div className={cn("overflow-hidden rounded-lg border transition-opacity", loading && "opacity-60")} aria-busy={loading}>
        <Table>
          <TableHeader>
            {table.getHeaderGroups().map((group) => (
              <TableRow key={group.id}>
                {group.headers.map((header) => {
                  const col = columns[ids.indexOf(header.column.id)]
                  const sorted = header.column.getIsSorted()
                  const Icon = sorted === "asc" ? ArrowUp : sorted === "desc" ? ArrowDown : ArrowUpDown
                  return (
                    <TableHead
                      key={header.id}
                      className={cn("h-11 whitespace-nowrap", col?.numeric && "text-right", col?.className)}
                      aria-sort={sorted === "asc" ? "ascending" : sorted === "desc" ? "descending" : undefined}
                    >
                      {header.column.getCanSort() ? (
                        <button
                          type="button" onClick={header.column.getToggleSortingHandler()}
                          className={cn("inline-flex min-h-10 items-center gap-1 rounded-sm font-semibold focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none", col?.numeric && "flex-row-reverse")}
                        >
                          {flexRender(header.column.columnDef.header, header.getContext())}
                          <Icon className={cn("size-3.5", !sorted && "opacity-50")} aria-hidden />
                          <span className="sr-only">{sorted === "asc" ? ", sorted A to Z" : sorted === "desc" ? ", sorted Z to A" : ", click to sort"}</span>
                        </button>
                      ) : (
                        <span className="font-semibold">{flexRender(header.column.columnDef.header, header.getContext())}</span>
                      )}
                    </TableHead>
                  )
                })}
              </TableRow>
            ))}
          </TableHeader>
          <TableBody>
            {table.getRowModel().rows.length ? (
              table.getRowModel().rows.map((row) => (
                <TableRow key={row.id}>
                  {row.getVisibleCells().map((cell) => {
                    const col = columns[ids.indexOf(cell.column.id)]
                    return (
                      <TableCell key={cell.id} className={cn("py-2.5", col?.numeric && "text-right tabular-nums", col?.className)}>
                        {col ? cellContent(col, row.original) : null}
                      </TableCell>
                    )
                  })}
                </TableRow>
              ))
            ) : (
              <TableRow>
                <TableCell colSpan={visibleCount} className="h-24 text-center text-muted-foreground">
                  {any ? `No ${noun} match.` : (emptyText ?? `No ${noun} yet.`)}
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>

      {total > 0 ? (
        <div className="flex flex-col items-center gap-3 sm:flex-row sm:justify-between">
          <p className="text-sm text-muted-foreground" aria-live="polite">
            {first}–{last} of {total.toLocaleString()} {noun}
          </p>
          {pageCount > 1 ? (
            <nav aria-label="Pages" className="flex items-center gap-1">
              <Button variant="outline" size="icon" aria-label="Previous page" disabled={pageIndex === 0} onClick={() => setPage(pageIndex - 1)}>
                <ChevronLeft />
              </Button>
              {pageList(pageIndex, pageCount).map((p, i) =>
                p === null ? (
                  <span key={`gap-${i}`} className="px-1 text-muted-foreground" aria-hidden>…</span>
                ) : (
                  <Button
                    key={p} variant={p === pageIndex ? "default" : "outline"} size="icon" onClick={() => setPage(p)}
                    aria-label={`Page ${p + 1}`} aria-current={p === pageIndex ? "page" : undefined}
                  >
                    {p + 1}
                  </Button>
                )
              )}
              <Button variant="outline" size="icon" aria-label="Next page" disabled={pageIndex >= pageCount - 1} onClick={() => setPage(pageIndex + 1)}>
                <ChevronRight />
              </Button>
            </nav>
          ) : null}
        </div>
      ) : null}
    </div>
  )
}

/** Page buttons to show (0-based): the first, the last and the two around the current one, with null for a gap. Fits a phone. */
function pageList(current: number, count: number): (number | null)[] {
  if (count <= 5) return Array.from({ length: count }, (_, i) => i)
  const wanted = new Set([0, count - 1, current - 1, current, current + 1].filter((p) => p >= 0 && p < count))
  const sorted = [...wanted].sort((a, b) => a - b)
  const out: (number | null)[] = []
  sorted.forEach((p, i) => {
    if (i > 0 && p - sorted[i - 1] > 1) out.push(null)
    out.push(p)
  })
  return out
}
