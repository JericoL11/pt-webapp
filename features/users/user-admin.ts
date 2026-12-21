import "server-only"
import { usernameToEmail } from "@/lib/auth/username"
import { createAdminClient } from "@/lib/supabase/admin"

// Helpers for the Auth side of user administration. They are NOT Server Actions: every caller
// (features/users/users.actions.ts, features/employees/employees.actions.ts) has already run
// requireRole(rolesFor("users.manage")) or employees.office.manage.

const BAN_FOREVER = "876000h" // ~100 years; Supabase has no "ban" without a duration

/** Creates the Auth login for a username. Returns the new user id, or a reason. */
export async function createAuthLogin(username: string, password: string) {
  const admin = createAdminClient()
  const { data, error } = await admin.auth.admin.createUser({
    email: usernameToEmail(username),
    password,
    email_confirm: true,
  })
  if (error || !data.user) {
    return { ok: false as const, taken: error?.code === "email_exists", message: error?.message ?? "Could not create the login." }
  }
  return { ok: true as const, userId: data.user.id }
}

export async function deleteAuthLogin(userId: string) {
  const { error } = await createAdminClient().auth.admin.deleteUser(userId)
  if (error) console.error(`Auth user ${userId} could not be removed after a failed registration: ${error.code}.`)
}

export async function setAuthPassword(userId: string, password: string) {
  const { error } = await createAdminClient().auth.admin.updateUserById(userId, { password })
  return error ? { ok: false as const, message: error.message } : { ok: true as const }
}

/** Blocks (or unblocks) sign-in and token refresh for a login. */
export async function setAuthBanned(userId: string, banned: boolean) {
  const { error } = await createAdminClient().auth.admin.updateUserById(userId, {
    ban_duration: banned ? BAN_FOREVER : "none",
  })
  return error ? { ok: false as const, message: error.message } : { ok: true as const }
}
