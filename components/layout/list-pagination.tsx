import Link from "next/link"
import { ChevronLeft, ChevronRight } from "lucide-react"
import { Button } from "@/components/ui/button"

/** Previous / next links that keep the current filters. Renders nothing for a single page. */
export function ListPagination({
  page,
  pageCount,
  total,
  hrefForPage,
}: {
  page: number
  pageCount: number
  total: number
  hrefForPage: (page: number) => string
}) {
  if (pageCount <= 1) {
    return <p className="text-sm text-muted-foreground">{total} {total === 1 ? "record" : "records"}</p>
  }
  return (
    <div className="flex items-center justify-between gap-3">
      <p className="text-sm text-muted-foreground">
        Page {page} of {pageCount} · {total} records
      </p>
      <div className="flex gap-2">
        {page > 1 ? (
          <Button asChild variant="outline" size="sm">
            <Link href={hrefForPage(page - 1)}><ChevronLeft /> Previous</Link>
          </Button>
        ) : null}
        {page < pageCount ? (
          <Button asChild variant="outline" size="sm">
            <Link href={hrefForPage(page + 1)}>Next <ChevronRight /></Link>
          </Button>
        ) : null}
      </div>
    </div>
  )
}

/** Builds "/path?x=1&page=2" from the active filters, leaving out empty values. */
export function listHref(path: string, params: Record<string, string | undefined>, page?: number) {
  const search = new URLSearchParams()
  for (const [key, value] of Object.entries(params)) if (value) search.set(key, value)
  if (page && page > 1) search.set("page", String(page))
  const query = search.toString()
  return query ? `${path}?${query}` : path
}
