import "server-only"
import { requireUser } from "@/lib/dal/user"
import { createClient } from "@/lib/supabase/server"
import type { AppRole } from "@/lib/dal/permissions"

export type MyProfile = {
  username: string
  role: AppRole
  employeeNumber: string
  fullName: string
  position: string | null
  phone: string | null
  email: string | null
  mustChangePassword: boolean
}

/** The signed-in person's own details for the Settings page (read-only). */
export async function getMyProfile(): Promise<MyProfile> {
  const user = await requireUser({ allowPasswordChange: true })
  const supabase = await createClient()

  const { data, error } = await supabase
    .from("employees")
    .select("employee_no, first_name, last_name, job_title, phone, email")
    .eq("id", user.employeeId)
    .maybeSingle()
  if (error) throw new Error(`Could not load your details: ${error.message}`)

  return {
    username: user.username,
    role: user.role,
    employeeNumber: data?.employee_no ?? "",
    fullName: data ? `${data.first_name} ${data.last_name}`.trim() : user.name,
    position: data?.job_title ?? null,
    phone: data?.phone ?? null,
    email: data?.email ?? null,
    mustChangePassword: user.mustChangePassword,
  }
}
