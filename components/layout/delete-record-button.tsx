"use client"

import { useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { Trash2 } from "lucide-react"
import { toast } from "sonner"
import { IconTooltip } from "@/components/layout/icon-tooltip"
import {
  AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from "@/components/ui/alert-dialog"
import { Button } from "@/components/ui/button"
import { Spinner } from "@/components/ui/spinner"
import type { ActionResult, Saved } from "@/lib/action-result"

/**
 * Delete with a confirmation, as a header button or (`icon`) a row icon in a list. With `blocked`, the icon is greyed and a
 * tap says why. The action is called directly, not through a form state: once it succeeds the record, and often this
 * component, is gone, so the toast and the move to `next` happen here in the click handler.
 */
export function DeleteRecordButton({
  name, description, action, icon, blocked,
}: {
  name: string; description: string; action: () => Promise<ActionResult<Saved>>; icon?: boolean; blocked?: string
}) {
  const router = useRouter()
  const [pending, startTransition] = useTransition()
  const [error, setError] = useState<string | null>(null)

  function confirmDelete() {
    setError(null)
    startTransition(async () => {
      const result = await action()
      if (result.ok) {
        toast.success(result.data.message)
        if (result.data.next) router.push(result.data.next)
      } else {
        setError(result.error)
      }
    })
  }

  if (blocked) {
    return (
      <IconTooltip label={blocked}>
        <Button type="button" variant="ghost" size="icon-sm" aria-disabled className="opacity-40" aria-label={`Delete ${name}: ${blocked}`} onClick={() => toast.info(blocked)}>
          <Trash2 />
        </Button>
      </IconTooltip>
    )
  }

  const trigger = icon ? (
    <Button type="button" variant="ghost" size="icon-sm" className="text-destructive" aria-label={`Delete ${name}`}><Trash2 /></Button>
  ) : (
    <Button type="button" variant="outline" className="text-destructive"><Trash2 /> Delete</Button>
  )

  return (
    <AlertDialog onOpenChange={() => setError(null)}>
      {icon ? (
        <IconTooltip label="Delete"><AlertDialogTrigger asChild>{trigger}</AlertDialogTrigger></IconTooltip>
      ) : (
        <AlertDialogTrigger asChild>{trigger}</AlertDialogTrigger>
      )}
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Delete {name}?</AlertDialogTitle>
          <AlertDialogDescription>{description}</AlertDialogDescription>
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
