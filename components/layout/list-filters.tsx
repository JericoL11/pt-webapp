"use client"

import { createContext, useContext, useTransition, type FormEvent, type ReactNode } from "react"
import { useRouter } from "next/navigation"
import { Filter, Search } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Spinner } from "@/components/ui/spinner"
import { cn } from "@/lib/utils"

const Pending = createContext(false)

/**
 * The filter bar and the results of a list page. Pressing Search moves to the same page with
 * the filters in the address (client-side, so the sidebar and layout stay put), and while the
 * new rows load the Search button shows a spinner and the old rows fade, so the person can
 * see that something is happening. Fields left empty are not added to the address.
 *
 *   <ListFilters action="/mechanics" controls={<> inputs, <FilterSubmit>Search</FilterSubmit> </>}>
 *     the filtered table
 *   </ListFilters>
 */
export function ListFilters({
  action, controls, children,
}: { action: string; controls: ReactNode; children: ReactNode }) {
  const router = useRouter()
  const [pending, startTransition] = useTransition()

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const params = new URLSearchParams()
    for (const [key, value] of new FormData(event.currentTarget)) {
      if (typeof value === "string" && value !== "") params.set(key, value)
    }
    const query = params.toString()
    startTransition(() => router.push(query ? `${action}?${query}` : action))
  }

  return (
    <Pending value={pending}>
      <form onSubmit={onSubmit} className="flex flex-wrap items-center gap-2" role="search">
        {controls}
      </form>
      <div aria-busy={pending} className={cn("space-y-6 transition-opacity", pending && "opacity-60")}>
        {children}
      </div>
    </Pending>
  )
}

/** The submit button of a ListFilters bar: shows a spinner instead of its icon while loading. */
export function FilterSubmit({ icon = "search", children }: { icon?: "search" | "filter"; children: ReactNode }) {
  const pending = useContext(Pending)
  const Icon = icon === "filter" ? Filter : Search
  return (
    <Button type="submit" variant="secondary" disabled={pending}>
      {pending ? <Spinner /> : <Icon />} {children}
    </Button>
  )
}
