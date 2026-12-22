import { buildReportWorkbook, reportFilename } from "@/features/reports/excel/build"
import { EXPORT_REPORTS, resolvePeriod, type ExportReport } from "@/features/reports/reports.schema"
import { rolesFor } from "@/lib/dal/permissions"
import { loadUser } from "@/lib/dal/user"
import { todayInManila } from "@/lib/dates"
import { xlsxResponse } from "@/lib/excel/download"

/**
 * Excel download of a report: GET /reports/export/monthly-pnl?from=2026-01&to=2026-12.
 * Back office only (Staff and mechanics get 403, nobody signed in gets 401). Runs at request time because it reads the
 * session; never cached, since it holds the shop's money. No `export const dynamic`: unsupported with cacheComponents.
 */
export async function GET(request: Request, { params }: RouteContext<"/reports/export/[report]">) {
  const user = await loadUser()
  if (!user) return new Response("Sign in first.", { status: 401 })
  if (!rolesFor("reports.export").includes(user.role)) return new Response("Your role cannot export reports.", { status: 403 })

  const { report } = await params
  if (!(EXPORT_REPORTS as readonly string[]).includes(report)) return new Response("Unknown report.", { status: 404 })

  const search = new URL(request.url).searchParams
  const today = await todayInManila()
  const aging = search.get("aging") ?? undefined
  const period = resolvePeriod({ from: search.get("from") ?? undefined, to: search.get("to") ?? undefined }, today)
  const workbook = await buildReportWorkbook(report as ExportReport, period, user.name, { aging })
  return xlsxResponse(workbook, reportFilename(report as ExportReport, period, today, aging))
}
