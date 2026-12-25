import { ActivityTimeline } from "@/features/audit/activity-timeline"
import { getRecordHistory } from "@/features/audit/audit.queries"
import { Card, CardContent } from "@/components/ui/card"

/** Text shown elsewhere on the record's page, so the History does not repeat it: a task's service note (the Report summary). */
const NOT_REPEATED = ["service_note", "summary_note", "mechanic_id"]

const WHEN = new Intl.DateTimeFormat("en-PH", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Manila" })

/**
 * The History tab of a record: who created it, who last changed it, then every change.
 * Shared by every module. RLS decides which entries each role can see.
 */
export async function RecordHistory({
  tableName, recordId, childLabels,
}: {
  tableName: string; recordId: string
  /** Friendly names for child tables whose changes are included (a customer's vehicles: { vehicles: "Vehicle" }). */
  childLabels?: Record<string, string>
}) {
  const entries = await getRecordHistory(tableName, recordId)
  const created = [...entries].reverse().find((e) => e.action === "create")
  const changed = entries.find((e) => e.action !== "create")

  return (
    <div className="space-y-4">
      <Card>
        <CardContent className="grid gap-3 text-sm sm:grid-cols-2">
          <div>
            <p className="text-muted-foreground">Created</p>
            <p>{created ? `${WHEN.format(new Date(created.at))} by ${created.actorName ?? "the system"}` : "—"}</p>
          </div>
          <div>
            <p className="text-muted-foreground">Last changed</p>
            <p>{changed ? `${WHEN.format(new Date(changed.at))} by ${changed.actorName ?? "the system"}` : "Not changed since it was created"}</p>
          </div>
        </CardContent>
      </Card>
      <Card>
        <CardContent>
          <ActivityTimeline entries={entries} tableLabels={childLabels} hideFields={NOT_REPEATED} />
        </CardContent>
      </Card>
    </div>
  )
}
