import { buildUpdatesWorkbook } from "@/features/system-updates/excel"
import { dateRange, updatesBetween } from "@/features/system-updates/updates"
import { rolesFor } from "@/lib/dal/permissions"
import { loadUser } from "@/lib/dal/user"
import { todayInManila } from "@/lib/dates"
import { xlsxResponse } from "@/lib/excel/download"

/** Excel copy of System updates. Admin only (401 signed out, 403 any other role). */
export async function GET(request: Request) {
  const user = await loadUser()
  if (!user) return new Response("Sign in first.", { status: 401 })
  if (!rolesFor("updates.view").includes(user.role)) return new Response("Your role cannot download this.", { status: 403 })

  const search = new URL(request.url).searchParams
  const range = dateRange(search.get("from"), search.get("to"))
  const name = range.from ? `${range.from}_to_${range.to}` : await todayInManila()
  return xlsxResponse(buildUpdatesWorkbook(updatesBetween(range), user.name, range), `PT-Cebu_System-updates_${name}.xlsx`)
}
