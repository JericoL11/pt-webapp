import { redirect } from "next/navigation"
import type { NextRequest } from "next/server"
import { createClient } from "@/lib/supabase/server"

/**
 * The link in the password-reset email lands here. It checks the one-time token, which
 * starts a short reset session (cookies), then shows the new-password page.
 * An old, used or tampered link goes back to /forgot-password with a message.
 */
export async function GET(request: NextRequest) {
  const tokenHash = request.nextUrl.searchParams.get("token_hash")
  const type = request.nextUrl.searchParams.get("type")

  if (tokenHash && type === "recovery") {
    const supabase = await createClient()
    const { error } = await supabase.auth.verifyOtp({ type: "recovery", token_hash: tokenHash })
    if (!error) redirect("/reset-password")
  }

  redirect("/forgot-password?error=link")
}
