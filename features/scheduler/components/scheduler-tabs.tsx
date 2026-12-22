import { RecordTabs } from "@/components/layout/record-tabs"

/** Board | Calendar, for back office. The two are separate pages, so Back and shared links work. */
export function SchedulerTabs({ active }: { active: "board" | "calendar" }) {
  return (
    <RecordTabs
      tabs={[
        { label: "Board", href: "/scheduler", active: active === "board" },
        { label: "Calendar", href: "/scheduler/calendar", active: active === "calendar" },
      ]}
    />
  )
}
