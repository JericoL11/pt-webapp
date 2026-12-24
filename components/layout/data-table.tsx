"use client"

import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import DataTable from "datatables.net-react"
import DataTablesCore, { type Api, type Config } from "datatables.net-dt"
import { StatusCards } from "@/components/layout/status-cards"
import "datatables.net-buttons-dt"
import "datatables.net-buttons/js/buttons.colVis.mjs"
import "datatables.net-dt/css/dataTables.dataTables.css"
import "datatables.net-buttons-dt/css/buttons.dataTables.css"

// Tells the React wrapper which DataTables build to use. `use` here is the library's setup call, not React's `use` hook.
// eslint-disable-next-line react-hooks/rules-of-hooks
DataTable.use(DataTablesCore)

/** One column of a `DataTableList`. */
export type DataColumn<T> = {
  title: string
  /** The plain value of the cell: what it is sorted by and searched for, and what it shows when there is no `cell`. */
  value: (row: T) => string | number | null | undefined
  /** What the cell shows (links, badges, buttons). Defaults to `value`, or "—" when that is empty. */
  cell?: (row: T) => React.ReactNode
  /** Extra words the search box should find in this column, such as "VIP" or a status word. */
  search?: (row: T) => string
  /** A number (count, money): right-aligned and sorted as a number. Every other column is sorted and aligned as text. */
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

type Props<T> = {
  rows: T[]
  columns: DataColumn<T>[]
  /** What the rows are, plural: "repair orders". Used in the count and the empty messages. */
  noun: string
  /** Placeholder of the search box, saying what it looks in: "Number, customer or plate". */
  searchHint?: string
  /** Shown when there are no rows at all, e.g. "Everyone has a login." Default "No <things> yet." */
  emptyText?: string
  /** Rows per page at first. Default 20. */
  pageLength?: number
  /** Text already in the search box when the page opens, from the page's `?q=` (a link such as the Dashboard's "/repair-orders?q=pending"). */
  initialSearch?: string
  /** Status cards above the table. Their counts follow the search box; a click shows only that value ("All" shows every row). */
  cards?: TableCards<T>
  /** The card chosen when the page opens, from the page's `?status=` (the Dashboard's "/repair-orders?status=pending"). */
  initialCard?: string
}

/**
 * Every list page's table: the DataTables library (datatables.net) with its search box, sorting by column, page numbers,
 * rows per page and a Columns menu. The server sends the rows the signed-in role may see (up to LIST_MAX_ROWS) and keeps
 * their order (newest first) until a header is clicked. Cells can hold React (links, `StatusBadge`, icon buttons).
 */
export function DataTableList<T>({ rows, columns, noun, searchHint, emptyText, pageLength = 20, initialSearch, cards, initialCard }: Props<T>) {
  // Built once: the DataTables instance reads its options when it starts; new rows are swapped in by the wrapper.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const setup = useMemo(() => ({ ...build(columns, noun, searchHint, emptyText, pageLength, initialSearch), cards }), [])
  const table = useRef<{ dt: () => Api | null }>(null)
  const startCard = setup.cards?.options.some((o) => o.value === initialCard) ? (initialCard as string) : ""
  const [card, setCard] = useState(startCard)
  const cardRef = useRef(startCard)
  const [query, setQuery] = useState(initialSearch ?? "")

  // The chosen card is a row filter inside DataTables, so search, sorting, paging and the count all respect it.
  useEffect(() => {
    const dt = table.current?.dt()
    const cardsOf = setup.cards?.of
    if (!dt || !cardsOf) return
    dt.search.fixed("cards", (_cell, row: T) => !cardRef.current || cardsOf(row) === cardRef.current)
    if (cardRef.current) dt.draw()
  }, [setup])

  const onSearch = useCallback(() => {
    const dt = table.current?.dt()
    if (dt) setQuery(String(dt.search() ?? ""))
  }, [])

  // The counts follow what is typed in the search box (every word must appear in the row, as DataTables searches), but not the card.
  const texts = useMemo(() => rows.map((r) => setup.rowText(r)), [rows, setup])
  const counts = useMemo(() => {
    const result: Record<string, number> = {}
    if (!setup.cards) return result
    const words = query.toLowerCase().split(/\s+/).filter(Boolean)
    rows.forEach((r, i) => {
      if (!words.every((w) => texts[i].includes(w))) return
      const value = setup.cards!.of(r)
      result[value] = (result[value] ?? 0) + 1
    })
    return result
  }, [rows, texts, query, setup])

  const choose = (value: string) => {
    cardRef.current = value
    setCard(value)
    table.current?.dt()?.draw()
  }

  return (
    <div className="pt-data-table space-y-4">
      {setup.cards ? (
        <StatusCards options={setup.cards.options} counts={counts} active={card || undefined} allLabel={setup.cards.allLabel} onSelect={choose} />
      ) : null}
      <DataTable ref={table} onSearch={onSearch} data={rows} columns={setup.columns} slots={setup.slots} options={setup.options} className="w-full text-sm" />
    </div>
  )
}

function build<T>(columns: DataColumn<T>[], noun: string, searchHint: string | undefined, emptyText: string | undefined, pageLength: number, initialSearch: string | undefined) {
  const options: Config = {
    order: [],
    search: { search: initialSearch ?? "" },
    pageLength,
    lengthMenu: [10, 20, 50, 100],
    autoWidth: false,
    deferRender: true,
    layout: {
      topStart: "search",
      topEnd: ["pageLength", { buttons: [{ extend: "colvis", text: "Columns", columns: ":not(.dt-keep)" }] }],
      bottomStart: "info",
      bottomEnd: "paging",
    },
    language: {
      search: "Search",
      searchPlaceholder: searchHint ?? `Search ${noun}`,
      lengthMenu: "_MENU_ per page",
      info: `_START_–_END_ of _TOTAL_ ${noun}`,
      infoEmpty: `No ${noun}`,
      infoFiltered: "(found in _MAX_)",
      zeroRecords: `No ${noun} match.`,
      emptyTable: emptyText ?? `No ${noun} yet.`,
      aria: { paginate: { first: "First page", previous: "Previous page", next: "Next page", last: "Last page" } },
    },
  }
  const plain = (c: DataColumn<T>, row: T) => c.value(row) ?? ""
  const filterText = (c: DataColumn<T>, row: T) => [plain(c, row), c.search?.(row)].filter(Boolean).join(" ")
  return {
    /** Everything the search box looks at in one row, in lower case (for the cards' counts). */
    rowText: (row: T) => columns.map((c) => filterText(c, row)).join(" ").toLowerCase(),
    columns: columns.map((c) => ({
      title: c.title,
      data: null,
      className: [c.className, c.numeric ? "text-right tabular-nums" : "", c.hideable === false ? "dt-keep" : ""].filter(Boolean).join(" "),
      orderable: c.sortable !== false,
      // Without a type DataTables guesses one and right-aligns dates; ISO dates sort correctly as text.
      type: c.numeric ? "num" : "string",
    })),
    // A slot is called for every use of the cell: React for the screen, the plain value for sorting and searching.
    // It must take exactly three arguments, so the wrapper passes `type`.
    slots: Object.fromEntries(
      columns.map((c, i) => [
        i,
        (_data: unknown, type: string, row: T) => {
          if (type === "display") {
            if (c.cell) return <>{c.cell(row)}</>
            const v = plain(c, row)
            return v === "" ? "—" : String(v)
          }
          if (type === "filter") return filterText(c, row)
          return plain(c, row)
        },
      ])
    ),
    options,
  }
}
