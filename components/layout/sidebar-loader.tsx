import { redirect } from "next/navigation"
import { getCurrentUser } from "@/lib/dal/user"
import { AppSidebar } from "./app-sidebar"

/** Reads the session inside <Suspense> so the rest of the layout can render immediately. */
export async function SidebarLoader() {
  const user = await getCurrentUser()
  if (!user) redirect("/login")
  return <AppSidebar user={{ name: user.name, username: user.username, role: user.role }} />
}

export function SidebarFallback() {
  return <div className="hidden w-(--sidebar-width) shrink-0 bg-sidebar md:block" aria-hidden />
}
