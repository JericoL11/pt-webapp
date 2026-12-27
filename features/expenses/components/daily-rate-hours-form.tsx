"use client"

import Link from "next/link"
import { useActionState, useState } from "react"
import { FieldText } from "@/components/layout/field-text"
import { useFocusFirstError } from "@/components/layout/use-focus-first-error"
import { useSuccessToast } from "@/components/layout/use-success-toast"
import { Button } from "@/components/ui/button"
import { FieldGroup } from "@/components/ui/field"
import { Spinner } from "@/components/ui/spinner"
import { type DayShare, previewShares } from "@/features/expenses/daily-rate"
import { setDailyRateHours } from "@/features/expenses/expenses.actions"
import { formatMoney } from "@/lib/format"

/** Correct the hours of one daily rate share, showing what it does to every pending share before it is saved. */
export function DailyRateHoursForm({
  expenseId, hours, rate, shares, cancelHref,
}: {
  expenseId: string; hours: number | null; rate: number; cancelHref: string
  shares: DayShare[]
}) {
  const [state, action, pending] = useActionState(setDailyRateHours, null)
  const formRef = useFocusFirstError(state)
  useSuccessToast(state, (saved) => saved)
  const errors = state && !state.ok ? state.fieldErrors : undefined
  const typed = state && !state.ok ? state.values : undefined
  const [value, setValue] = useState(typed?.hours ?? (hours ? String(hours) : ""))
  const next = Number(value) > 0 && Number(value) <= 24 ? previewShares(shares, rate, expenseId, Number(value)) : null
  const changed = next ? shares.filter((s) => next.amounts.has(s.id) && next.amounts.get(s.id) !== s.amount) : []

  return (
    <form ref={formRef} action={action} className="space-y-6" noValidate>
      <input type="hidden" name="expenseId" value={expenseId} />
      <FieldGroup>
        <FieldText
          name="hours" label="Hours on this repair order" inputMode="decimal" errors={errors} defaultValue={value} onValueChange={setValue}
          description="Leave it empty to use the hours of the tasks."
        />
      </FieldGroup>

      <div className="rounded-md border p-4 text-sm" aria-live="polite">
        {!value ? <p>The hours of the tasks are used.</p>
          : !next ? <p>Enter hours above 0, at most 24.</p>
            : changed.length === 0 && next.newOverhead === null ? <p>No amount changes.</p>
              : (
                <ul className="space-y-1">
                  {changed.map((s) => (
                    <li key={s.id}>
                      {s.id === expenseId ? "This expense" : `Also ${s.overhead ? "shop overhead" : s.roNo}`}: {formatMoney(s.amount)} → <span className="font-semibold">{formatMoney(next.amounts.get(s.id) ?? 0)}</span>
                    </li>
                  ))}
                  {next.newOverhead !== null ? <li>Also shop overhead (unused hours): <span className="font-semibold">{formatMoney(next.newOverhead)}</span></li> : null}
                </ul>
              )}
      </div>

      {state && !state.ok && !errors ? <p role="alert" className="text-sm text-destructive">{state.error}</p> : null}

      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={pending}>
          {pending ? <Spinner /> : null}
          {pending ? "Saving…" : "Save hours"}
        </Button>
        <Button asChild variant="outline"><Link href={cancelHref} scroll={false}>Cancel</Link></Button>
      </div>
    </form>
  )
}
