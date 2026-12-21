"use client"

import { useOptimistic, useTransition } from "react"
import { toast } from "sonner"
import { Spinner } from "@/components/ui/spinner"
import { Switch } from "@/components/ui/switch"
import { setCustomerVip } from "@/features/customers/customers.actions"

/** The quick VIP switch on the customer's page. Only shown to roles that may set VIP. Changes at once and shows a toast. */
export function VipSwitch({ id, isVip }: { id: string; isVip: boolean }) {
  const [pending, startTransition] = useTransition()
  const [checked, setChecked] = useOptimistic(isVip)

  function change(next: boolean) {
    startTransition(async () => {
      setChecked(next)
      const result = await setCustomerVip(id, next)
      if (result.ok) toast.success(result.data.message)
      else toast.error(result.error)
    })
  }

  return (
    <div className="flex items-center gap-2">
      <Switch id="vip-switch" checked={checked} onCheckedChange={change} disabled={pending} />
      <label htmlFor="vip-switch" className="text-sm font-medium">VIP customer</label>
      {pending ? <Spinner className="size-4" /> : null}
    </div>
  )
}
