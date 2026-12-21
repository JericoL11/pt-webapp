import { Suspense } from "react"
import { AppLoading, AppShell } from "@/components/layout/app-shell"

export default function AppLayout({ children }: LayoutProps<"/">) {
  return (
    <Suspense fallback={<AppLoading />}>
      <AppShell>{children}</AppShell>
    </Suspense>
  )
}
