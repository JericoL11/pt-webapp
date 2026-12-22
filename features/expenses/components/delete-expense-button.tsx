"use client"

import { useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { Trash2 } from "lucide-react"
import { toast } from "sonner"
import {
  AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from "@/components/ui/alert-dialog"
import { Button } from "@/components/ui/button"
import { Spinner } from "@/components/ui/spinner"
import { deleteExpense } from "@/features/expenses/expenses.actions"

/** Soft delete of a pending expense, with a confirmation. Called directly: the page no longer has the record afterwards. */
export function DeleteExpenseButton({ id, nextHref }: { id: string; /** Where to go afterwards; the Expenses list when omitted. A repair order's page when the person came from there. */ nextHref?: string }) {
  const router = useRouter()
  const [pending, startTransition] = useTransition()
  const [error, setError] = useState<string | null>(null)

  function confirmDelete() {
    setError(null)
    startTransition(async () => {
      const result = await deleteExpense(id)
      if (result.ok) {
        toast.success(result.data.message)
        const next = nextHref ?? result.data.next
        if (next) router.push(next)
      } else {
        setError(result.error)
      }
    })
  }

  return (
    <AlertDialog onOpenChange={() => setError(null)}>
      <AlertDialogTrigger asChild>
        <Button type="button" variant="outline" className="text-destructive"><Trash2 /> Delete</Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Delete this expense?</AlertDialogTitle>
          <AlertDialogDescription>
            It disappears from the Expenses list and its files are no longer shown. The history keeps a record of it. To keep it on file instead, cancel it.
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
