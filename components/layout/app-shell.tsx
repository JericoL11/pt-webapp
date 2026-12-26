import { io } from "next/cache"
import { redirect } from "next/navigation"
import { Suspense, type ReactNode } from "react"
import { Separator } from "@/components/ui/separator"
import { SidebarInset, SidebarProvider, SidebarTrigger } from "@/components/ui/sidebar"
import { getCurrentUser } from "@/lib/dal/user"
import { AppSidebar } from "./app-sidebar"
import { FullScreenLoading } from "./full-screen-loading"
import { IdleTimeout } from "./idle-timeout"
import { PageLoading } from "./page-loading"

/** The server's clock, for the idle rule. */
async function serverTime() {
  await io()
  return Date.now()
}

/**
 * The signed-in layout: sidebar, top bar and the page. It waits for the session before showing anything, so the sidebar and
 * the page appear together instead of the page showing first and the sidebar popping in. Render it inside <Suspense> with
 * `AppLoading` as the fallback (the session is request-time data).
 */
export async function AppShell({ children }: { children: ReactNode }) {
  const user = await getCurrentUser()
  if (!user) redirect("/login")
  const serverNow = await serverTime()

  return (
    <SidebarProvider>
      <IdleTimeout serverNow={serverNow} />
      <AppSidebar user={{ name: user.name, username: user.username, role: user.role }} />
      {/* min-w-0: a wide table scrolls inside its own box instead of stretching the page sideways. */}
      <SidebarInset className="min-w-0">
        <header className="flex h-14 shrink-0 items-center gap-2 border-b px-4">
          <SidebarTrigger className="-ml-1" />
          <Separator orientation="vertical" className="mr-2 self-center data-[orientation=vertical]:h-4" />
          <span className="text-sm text-muted-foreground">PT Cebu Service</span>
        </header>
        <Suspense fallback={null}>
          <PageLoading />
        </Suspense>
        <main className="flex-1 space-y-6 p-4 md:p-6">{children}</main>
      </SidebarInset>
    </SidebarProvider>
  )
}

/** Full-screen wait shown until the session has loaded (right after signing in, or on a page reload). */
export function AppLoading() {
  return <FullScreenLoading />
}
