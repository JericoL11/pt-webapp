import "server-only"
import { generateTemporaryPassword } from "@/lib/auth/temporary-password"
import { suggestUsername } from "@/lib/auth/username"
import type { AppRole } from "@/lib/dal/permissions"
import { createAuthLogin, deleteAuthLogin } from "@/features/users/user-admin"
import type { createClient } from "@/lib/supabase/server"

type Supabase = Awaited<ReturnType<typeof createClient>>

/** True when a login with this username (any capital letters) already exists. Only Admin can read profiles, which is who calls this. */
export async function usernameTaken(supabase: Supabase, username: string) {
  const { data } = await supabase.from("profiles").select("id").ilike("username", username.replace(/[\\%_]/g, (c) => `\\${c}`)).limit(1)
  return (data?.length ?? 0) > 0
}

/** The username to suggest: first name plus the employee number (felix212), with a letter added if it is taken. */
export async function freeUsername(supabase: Supabase, firstName: string, employeeNo: string) {
  const base = suggestUsername(firstName, employeeNo)
  for (const suffix of ["", ..."abcdefghijklmnopqrstuvwxyz"]) {
    if (!(await usernameTaken(supabase, base + suffix))) return base + suffix
  }
  return base
}

/**
 * Creates the login of an employee that already exists, with the username the Admin chose (suggested as felix212): a
 * temporary password is generated and the profile row is saved as the signed-in Admin (RLS applies). Callers have
 * already checked the role and that the employee has no login.
 */
export async function giveEmployeeLogin(
  supabase: Supabase,
  employeeId: string,
  username: string,
  role: AppRole
): Promise<
  | { ok: true; username: string; temporaryPassword: string }
  | { ok: false; taken?: boolean; error: string; dbError?: { code?: string; message: string } }
> {
  const temporaryPassword = generateTemporaryPassword()
  const created = await createAuthLogin(username, temporaryPassword)
  if (!created.ok) {
    return created.taken ? { ok: false, taken: true, error: "That username is already taken." } : { ok: false, error: "The login could not be created. Try again." }
  }
  const { error } = await supabase.from("profiles").insert({
    id: created.userId,
    employee_id: employeeId,
    username,
    role,
    must_change_password: true,
  })
  if (error) {
    // Nothing was saved in the database; do not leave a login behind.
    await deleteAuthLogin(created.userId)
    return { ok: false, error: "The login could not be created. Try again.", dbError: error }
  }
  return { ok: true, username, temporaryPassword }
}
