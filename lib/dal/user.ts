import "server-only"
import { cache } from "react"
import { io } from "next/cache"
import { forbidden, redirect } from "next/navigation"
import { isAuthRetryableFetchError, type SupabaseClient } from "@supabase/supabase-js"
import { createClient } from "@/lib/supabase/server"
import type { Database } from "@/lib/supabase/database.types"
import { SESSION_LIMIT_MS, withTimeLimit } from "@/lib/supabase/time-limit"
import type { AppRole } from "./permissions"

/** The signed-in person, narrowed to what the UI needs. Never put tokens or emails in it. */
export type SessionUser = {
  id: string
  employeeId: string
  username: string
  name: string
  role: AppRole
  /** True after an Admin created the login or reset the password: the user must pick their own first. */
  mustChangePassword: boolean
}

/**
 * Reads the session cookie, then the user's profile and employee name.
 * Returns null when nobody is signed in, or when the login has no active profile
 * (a deactivated user keeps a valid Auth session until it expires, so this check matters).
 */
export async function loadUser(
  client?: SupabaseClient<Database>
): Promise<SessionUser | null> {
  // Checking the session token reads the clock. Mark it as request-time work so Next.js does
  // not try to prerender it (see node_modules/next/dist/docs/messages/blocking-prerender-current-time.md).
  await io()
  const supabase = client ?? (await createClient())

  const { data, error: sessionError } = await withTimeLimit(supabase.auth.getClaims(), SESSION_LIMIT_MS)
  // No answer is not "signed out": let error.tsx show it.
  if (isAuthRetryableFetchError(sessionError)) throw new Error(`Could not check your session: ${sessionError.message}`)
  const userId = data?.claims?.sub
  if (!userId) return null

  const { data: profile, error } = await supabase
    .from("profiles")
    .select("id, username, role, is_active, must_change_password, employee_id, employee:employees!profiles_employee_id_fkey(first_name, last_name)")
    .eq("id", userId)
    .is("deleted_at", null)
    .maybeSingle()

  // A failed lookup is an error, not "signed out": let error.tsx show it.
  if (error) throw new Error(`Could not load your profile: ${error.message}`)
  if (!profile || !profile.is_active || !profile.employee) return null

  return {
    id: profile.id,
    employeeId: profile.employee_id,
    username: profile.username,
    name: `${profile.employee.first_name} ${profile.employee.last_name}`.trim(),
    role: profile.role,
    mustChangePassword: profile.must_change_password,
  }
}

/**
 * The current user, looked up once per page load however many components and queries ask (React's `cache` is emptied after every
 * request, so nothing is kept between requests or shared between people). In a Server Action each call is a fresh lookup.
 * Returns null when signed out; pages and actions use requireUser() or requireRole(). Call it inside <Suspense>.
 */
export const getCurrentUser = cache((): Promise<SessionUser | null> => loadUser())

/**
 * The check for pages and Server Actions. Sends signed-out visitors to /login.
 * A user who still has a temporary password (set by an Admin) is sent to /settings to choose
 * their own before anything else works; only the Settings page passes allowPasswordChange.
 * Call it inside <Suspense> when rendering.
 */
export async function requireUser(options?: { allowPasswordChange?: boolean }): Promise<SessionUser> {
  const user = await getCurrentUser()
  if (!user) redirect("/login")
  if (user.mustChangePassword && !options?.allowPasswordChange) redirect("/settings")
  return user
}

/**
 * Role check. The first line of every Server Action and every restricted page:
 *   const user = await requireRole(rolesFor("users.manage"))
 * A signed-in user with the wrong role gets the 403 page (app/forbidden.tsx).
 */
export async function requireRole(roles: readonly AppRole[]): Promise<SessionUser> {
  const user = await requireUser()
  if (!roles.includes(user.role)) forbidden()
  return user
}
