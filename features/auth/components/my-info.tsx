import type { MyProfile } from "@/features/auth/auth.queries"

const ROLE_LABEL: Record<MyProfile["role"], string> = {
  admin: "Admin",
  manager: "Manager",
  service_admin: "Service Admin",
  staff: "Staff",
  mechanic: "Mechanic",
}

export function MyInfo({ profile }: { profile: MyProfile }) {
  const rows: [string, string | null][] = [
    ["Name", profile.fullName],
    ["Username", profile.username],
    ["Role", ROLE_LABEL[profile.role]],
    ["Employee no.", profile.employeeNumber],
    ["Job title", profile.position],
    ["Phone", profile.phone],
    ["Email", profile.email],
  ]
  return (
    <dl className="grid max-w-xl grid-cols-[9rem_1fr] gap-x-4 gap-y-3 text-sm">
      {rows.map(([label, value]) => (
        <div key={label} className="contents">
          <dt className="text-muted-foreground">{label}</dt>
          <dd className="font-medium">{value || "—"}</dd>
        </div>
      ))}
    </dl>
  )
}
