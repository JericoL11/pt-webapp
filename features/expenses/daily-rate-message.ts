import "server-only"
import { createClient } from "@/lib/supabase/server"

/** What to add to the "saved" message after scheduling mechanics on a repair order: who has no daily rate, whose day is split. */
export async function dailyRateMessage(mechanicIds: string[], date: string) {
  const supabase = await createClient()
  const { data, error } = await supabase.rpc("daily_rate_notes", { p_mechanics: mechanicIds, p_date: date })
  if (error) {
    console.error(`daily rate notes failed: ${error.code ?? "unknown"}.`)
    return ""
  }
  return data
    .map((m) =>
      !m.has_rate ? ` ${m.mechanic_name} has no daily rate, so no daily rate expense was added.`
        : m.orders > 1 ? ` The daily rate of ${m.mechanic_name} is now split between ${m.orders} orders.`
          : ""
    )
    .join("")
}
