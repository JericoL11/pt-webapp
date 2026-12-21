"use client"

import { useState, useTransition } from "react"
import { Trash2 } from "lucide-react"
import { toast } from "sonner"
import {
  AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from "@/components/ui/alert-dialog"
import { IconTooltip } from "@/components/layout/icon-tooltip"
import { Button } from "@/components/ui/button"
import { Spinner } from "@/components/ui/spinner"
import { deleteVehicle } from "@/features/customers/customers.actions"

/** Soft delete of one vehicle, with a confirmation. The customer's page stays; the row leaves the list and a toast confirms. */
export function DeleteVehicleButton({ id, label }: { id: string; label: string }) {
  const [open, setOpen] = useState(false)
  const [pending, startTransition] = useTransition()
  const [error, setError] = useState<string | null>(null)

  function confirmDelete() {
    setError(null)
    startTransition(async () => {
      const result = await deleteVehicle(id)
      if (result.ok) {
        toast.success(result.data.message)
        setOpen(false)
      } else {
        setError(result.error)
      }
    })
  }

  return (
    <AlertDialog open={open} onOpenChange={(next) => { setOpen(next); setError(null) }}>
      <IconTooltip label="Delete">
        <AlertDialogTrigger asChild>
          <Button type="button" variant="ghost" size="icon-sm" className="text-destructive" aria-label={`Delete ${label}`}><Trash2 /></Button>
        </AlertDialogTrigger>
      </IconTooltip>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Delete {label}?</AlertDialogTitle>
          <AlertDialogDescription>
            It leaves this customer&apos;s vehicle list and cannot be chosen for new repair orders. Past repair orders and the history keep it.
          </AlertDialogDescription>
        </AlertDialogHeader>
        {error ? <p role="alert" className="text-sm text-destructive">{error}</p> : null}
        <AlertDialogFooter>
          <AlertDialogCancel type="button">Cancel</AlertDialogCancel>
          <Button type="button" variant="destructive" disabled={pending} onClick={confirmDelete}>
            {pending ? <Spinner /> : null}
            {pending ? "Deleting…" : "Delete"}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
