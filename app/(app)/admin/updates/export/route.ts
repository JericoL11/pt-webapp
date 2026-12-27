import { buildUpdatesWorkbook } from "@/features/system-updates/excel"
import { SYSTEM_UPDATES } from "@/features/system-updates/updates"
import { rolesFor } from "@/lib/dal/permissions"
import { loadUser } from "@/lib/dal/user"
import { todayInManila } from "@/lib/dates"
import { xlsxResponse } from "@/lib/excel/download"

/** Excel copy of System updates. Admin only (401 signed out, 403 any other role). */
export async function GET() {
  const user = await loadUser()
  if (!user) return new Response("Sign in first.", { status: 401 })
  if (!rolesFor("updates.view").includes(user.role)) return new Response("Your role cannot download this.", { status: 403 })

  const today = await todayInManila()
  return xlsxResponse(buildUpdatesWorkbook(SYSTEM_UPDATES, user.name), `PT-Cebu_System-updates_${today}.xlsx`)
}
