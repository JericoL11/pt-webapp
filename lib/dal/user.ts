import "server-only"
import { cacheLife, io } from "next/cache"
import { forbidden, redirect } from "next/navigation"
import type { SupabaseClient } from "@supabase/supabase-js"
import { createClient } from "@/lib/supabase/server"
import type { Database } from "@/lib/supabase/database.types"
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

  const { data } = await supabase.auth.getClaims()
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
 * The current user for rendering (sidebar, greetings, hiding buttons).
 * Cached in the browser only, for a short time, so navigation stays instant. A change made by
 * an Admin (role, deactivation) shows up within about a minute, but never weakens security:
 * pages, Server Actions and RLS read the session fresh. Call it inside <Suspense>.
 */
export async function getCurrentUser(): Promise<SessionUser | null> {
  "use cache: private"
  cacheLife({ stale: 30, revalidate: 60, expire: 300 })
  return loadUser()
}

/**
 * Fresh, uncached check for pages and Server Actions. Sends signed-out visitors to /login.
 * A user who still has a temporary password (set by an Admin) is sent to /settings to choose
 * their own before anything else works; only the Settings page passes allowPasswordChange.
 * Call it inside <Suspense> when rendering.
 */
export async function requireUser(options?: { allowPasswordChange?: boolean }): Promise<SessionUser> {
  const user = await loadUser()
  if (!user) redirect("/login")
  if (user.mustChangePassword && !options?.allowPasswordChange) redirect("/settings")
  return user
}

/**
 * Fresh, uncached role check. The first line of every Server Action and every restricted page:
 *   const user = await requireRole(rolesFor("users.manage"))
 * A signed-in user with the wrong role gets the 403 page (app/forbidden.tsx).
 */
export async function requireRole(roles: readonly AppRole[]): Promise<SessionUser> {
  const user = await requireUser()
  if (!roles.includes(user.role)) forbidden()
  return user
}
