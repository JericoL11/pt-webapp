import "server-only"
import { io } from "next/cache"
import { createClient } from "@/lib/supabase/server"

/** How long after opening the email link the new password may be set. */
const RECOVERY_WINDOW_SECONDS = 15 * 60

/**
 * True when the current session was started from a password-reset email link within the
 * last 15 minutes. /reset-password needs this: an ordinary signed-in session must not be able
 * to set a new password without the current one (that is what Settings is for).
 */
export async function hasRecoverySession(): Promise<boolean> {
  await io() // reads the clock; see .claude/rules/nextjs-16.md
  const supabase = await createClient()
  const { data } = await supabase.auth.getClaims()
  const amr = (data?.claims?.amr ?? []) as { method?: string; timestamp?: number }[]
  const now = Math.floor(Date.now() / 1000)
  return amr.some(
    (entry) =>
      (entry.method === "recovery" || entry.method === "otp") &&
      typeof entry.timestamp === "number" &&
      now - entry.timestamp <= RECOVERY_WINDOW_SECONDS
  )
}
