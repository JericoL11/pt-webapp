"use client"

import { useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import {
  AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { Button } from "@/components/ui/button"
import { Spinner } from "@/components/ui/spinner"
import { deleteRepairOrder } from "@/features/repair-orders/repair-orders.actions"

/**
 * Soft delete of a pending repair order, with a confirmation. Opened from the Workflow dropdown (`open` / `onOpenChange`). Called
 * directly: the page no longer has the record afterwards.
 */
export function DeleteRepairOrderDialog({ id, roNo, open, onOpenChange }: { id: string; roNo: string; open: boolean; onOpenChange: (open: boolean) => void }) {
  const router = useRouter()
  const [pending, startTransition] = useTransition()
  const [error, setError] = useState<string | null>(null)

  function confirmDelete() {
    setError(null)
    startTransition(async () => {
      const result = await deleteRepairOrder(id)
      if (result.ok) {
        toast.success(result.data.message)
        if (result.data.next) router.push(result.data.next)
      } else {
        setError(result.error)
      }
    })
  }

  return (
    <AlertDialog open={open} onOpenChange={(next) => { onOpenChange(next); setError(null) }}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Delete {roNo}?</AlertDialogTitle>
          <AlertDialogDescription>
            It disappears from the Repair orders list. Its payments and the history stay in the records, and its expenses and scheduled tasks are removed too. To keep it on file instead, cancel it.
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
