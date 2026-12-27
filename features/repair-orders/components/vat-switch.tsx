"use client"

import { useOptimistic, useTransition } from "react"
import { toast } from "sonner"
import { Spinner } from "@/components/ui/spinner"
import { Switch } from "@/components/ui/switch"
import { setVat } from "@/features/repair-orders/repair-orders.actions"
import { VAT_PERCENT } from "@/features/repair-orders/repair-orders.schema"

/** VAT on the order's spare parts and labor, saved as soon as it is switched. */
export function VatSwitch({ id, enabled }: { id: string; enabled: boolean }) {
  const [pending, startTransition] = useTransition()
  const [checked, setChecked] = useOptimistic(enabled)

  function change(next: boolean) {
    startTransition(async () => {
      setChecked(next)
      const result = await setVat(id, next)
      if (result.ok) toast.success(result.data.message)
      else toast.error(result.error)
    })
  }

  return (
    <div className="flex min-h-10 items-center gap-3">
      <Switch id="vat" checked={checked} onCheckedChange={change} disabled={pending} />
      <label htmlFor="vat" className="text-sm font-medium">Add {VAT_PERCENT}% VAT to spare parts and labor</label>
      {pending ? <Spinner /> : null}
    </div>
  )
}
