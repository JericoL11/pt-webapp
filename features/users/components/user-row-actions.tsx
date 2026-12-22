"use client"

import { useState, useTransition } from "react"
import { KeyRound, MoreHorizontal, Power, ShieldCheck } from "lucide-react"
import { toast } from "sonner"
import { SelectField } from "@/components/layout/select-field"
import { TemporaryPasswordBox } from "@/components/layout/temporary-password-box"
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { IconTooltip } from "@/components/layout/icon-tooltip"
import { Button } from "@/components/ui/button"
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from "@/components/ui/dialog"
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { changeUserRole, resetUserPassword, setUserActive, type ResetResult } from "@/features/users/users.actions"
import { ROLE_HELP, ROLE_LABELS, ROLE_VALUES } from "@/lib/auth/roles"
import type { AppRole } from "@/lib/dal/permissions"

type Props = { userId: string; username: string; fullName: string; role: AppRole; isActive: boolean }
type Dialogs = "role" | "active" | "reset" | null

/** The ⋯ menu on a user row: change role, switch the login off or on, reset the password. */
export function UserRowActions({ userId, username, fullName, role, isActive }: Props) {
  const [open, setOpen] = useState<Dialogs>(null)
  const [newRole, setNewRole] = useState<AppRole>(role)
  const [reset, setReset] = useState<ResetResult | null>(null)
  const [pending, startTransition] = useTransition()

  function run(task: () => Promise<{ ok: boolean; error?: string }>, success: string, onDone?: () => void) {
    startTransition(async () => {
      const result = await task()
      if (result.ok) {
        toast.success(success)
        onDone?.()
      } else {
        toast.error(result.error ?? "Something went wrong.")
      }
    })
  }

  return (
    <>
      <DropdownMenu>
        <IconTooltip label="Actions">
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon-sm" aria-label={`Actions for ${username}`}><MoreHorizontal /></Button>
          </DropdownMenuTrigger>
        </IconTooltip>
        <DropdownMenuContent align="end">
          {/* A mechanic's or helper's login always has the Mechanic role, so there is nothing to change. */}
          {role !== "mechanic" ? (
            <DropdownMenuItem onSelect={() => { setNewRole(role); setOpen("role") }}><ShieldCheck /> Change role</DropdownMenuItem>
          ) : null}
          {isActive ? (
            <DropdownMenuItem onSelect={() => setOpen("reset")}><KeyRound /> Reset password</DropdownMenuItem>
          ) : null}
          <DropdownMenuItem onSelect={() => setOpen("active")}>
            <Power /> {isActive ? "Switch login off" : "Switch login on"}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      {/* Change role */}
      <Dialog open={open === "role"} onOpenChange={(o) => !o && setOpen(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Change role for {fullName || username}</DialogTitle>
            <DialogDescription>The new role applies the next time they open a page.</DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <SelectField
              value={newRole} onValueChange={(v) => setNewRole(v as AppRole)} aria-label="Role"
              options={ROLE_VALUES.map((r) => ({ value: r, label: ROLE_LABELS[r] }))}
            />
            <p className="text-sm text-muted-foreground">{ROLE_HELP[newRole]}</p>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(null)}>Cancel</Button>
            <Button
              disabled={pending || newRole === role}
              onClick={() => run(() => changeUserRole(userId, newRole), "Role changed.", () => setOpen(null))}
            >
              {pending ? "Saving…" : "Save role"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Switch off / on */}
      <AlertDialog open={open === "active"} onOpenChange={(o) => !o && setOpen(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{isActive ? "Switch this login off?" : "Switch this login on?"}</AlertDialogTitle>
            <AlertDialogDescription>
              {isActive
                ? `${fullName || username} will not be able to sign in, and what they had open stops working. Their records stay.`
                : `${fullName || username} will be able to sign in again with their current password.`}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => {
                e.preventDefault()
                run(() => setUserActive(userId, !isActive), isActive ? "Login switched off." : "Login switched on.", () => setOpen(null))
              }}
            >
              {isActive ? "Switch off" : "Switch on"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Reset password: confirm, then show the temporary password once */}
      <AlertDialog open={open === "reset" && !reset} onOpenChange={(o) => !o && setOpen(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Reset the password for {fullName || username}?</AlertDialogTitle>
            <AlertDialogDescription>
              Their current password stops working. You will get a temporary one to give them, and they must choose
              their own when they sign in. Use this for people who cannot use the email reset.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => {
                e.preventDefault()
                startTransition(async () => {
                  const result = await resetUserPassword(userId)
                  if (result.ok) setReset(result.data)
                  else toast.error(result.error)
                })
              }}
            >
              {pending ? "Resetting…" : "Reset password"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <Dialog open={Boolean(reset)} onOpenChange={(o) => { if (!o) { setReset(null); setOpen(null) } }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Password reset</DialogTitle>
            <DialogDescription>Close this window only after you have passed the password on.</DialogDescription>
          </DialogHeader>
          {reset ? <TemporaryPasswordBox username={reset.username} password={reset.temporaryPassword} /> : null}
          <DialogFooter>
            <Button onClick={() => { setReset(null); setOpen(null) }}>Done</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
