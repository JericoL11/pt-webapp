"use server"

import { revalidatePath } from "next/cache"
import { z } from "zod"
import type { ActionResult } from "@/lib/action-result"
import { isRole } from "@/lib/auth/roles"
import { generateTemporaryPassword } from "@/lib/auth/temporary-password"
import { rolesFor, type AppRole } from "@/lib/dal/permissions"
import { requireRole } from "@/lib/dal/user"
import { createClient } from "@/lib/supabase/server"
import { setAuthBanned, setAuthPassword } from "./user-admin"

const idSchema = z.uuid()
const SELF = "You cannot do this to your own account. Ask another Admin."

function refresh() {
  revalidatePath("/admin/users")
  revalidatePath("/admin/employees")
}

export async function changeUserRole(userId: string, role: string): Promise<ActionResult> {
  const admin = await requireRole(rolesFor("users.manage"))
  const id = idSchema.safeParse(userId)
  if (!id.success || !isRole(role)) return { ok: false, error: "That change is not valid." }
  if (id.data === admin.id) return { ok: false, error: SELF }

  const supabase = await createClient()
  const { data, error } = await supabase
    .from("profiles")
    .update({ role: role as AppRole })
    .eq("id", id.data)
    .is("deleted_at", null)
    .select("id")
  if (error) return { ok: false, error: "The role could not be changed. Try again." }
  if (!data?.length) return { ok: false, error: "User not found." }

  refresh()
  return { ok: true, data: undefined }
}

/** Turns a login off or on. An inactive login cannot sign in and every database rule treats it as no role. */
export async function setUserActive(userId: string, active: boolean): Promise<ActionResult> {
  const admin = await requireRole(rolesFor("users.manage"))
  const id = idSchema.safeParse(userId)
  if (!id.success) return { ok: false, error: "That change is not valid." }
  if (id.data === admin.id) return { ok: false, error: SELF }

  const supabase = await createClient()

  // Turning on: lift the Auth block first, so the profile never says "active" while sign-in is blocked.
  if (active) {
    const unbanned = await setAuthBanned(id.data, false)
    if (!unbanned.ok) return { ok: false, error: "The login could not be turned on. Try again." }
  }

  const { data, error } = await supabase
    .from("profiles")
    .update({ is_active: active })
    .eq("id", id.data)
    .is("deleted_at", null)
    .select("id")
  if (error) return { ok: false, error: "The change could not be saved. Try again." }
  if (!data?.length) return { ok: false, error: "User not found." }

  // Turning off: the profile is already inactive (so all access is gone); also block Auth sign-in and refresh.
  if (!active) {
    const banned = await setAuthBanned(id.data, true)
    if (!banned.ok) return { ok: false, error: "The login is switched off, but sign-in blocking failed. Try again." }
  }

  refresh()
  return { ok: true, data: undefined }
}

export type ResetResult = { username: string; temporaryPassword: string }

/** Admin reset for people who cannot use the email reset. Returns a temporary password to show once. */
export async function resetUserPassword(userId: string): Promise<ActionResult<ResetResult>> {
  const admin = await requireRole(rolesFor("users.manage"))
  const id = idSchema.safeParse(userId)
  if (!id.success) return { ok: false, error: "That change is not valid." }
  if (id.data === admin.id) return { ok: false, error: "Change your own password in Settings." }

  const supabase = await createClient()

  // Mark first: if the password step then fails, the user is merely asked to change a password they still have.
  const { data, error } = await supabase
    .from("profiles")
    .update({ must_change_password: true })
    .eq("id", id.data)
    .eq("is_active", true)
    .is("deleted_at", null)
    .select("username")
  if (error) return { ok: false, error: "The reset could not be started. Try again." }
  const profile = data?.[0]
  if (!profile) return { ok: false, error: "User not found, or the login is switched off." }

  const temporaryPassword = generateTemporaryPassword()
  const result = await setAuthPassword(id.data, temporaryPassword)
  if (!result.ok) return { ok: false, error: "The password could not be reset. Try again." }

  refresh()
  return { ok: true, data: { username: profile.username, temporaryPassword } }
}
