"use server"

import { headers } from "next/headers"
import { after } from "next/server"
import { z } from "zod"
import type { ActionResult, Saved } from "@/lib/action-result"
import { usernameToEmail } from "@/lib/auth/username"
import { loadUser, requireUser } from "@/lib/dal/user"
import { passwordResetEmail } from "@/lib/email/password-reset-email"
import { sendEmail } from "@/lib/email/send"
import { createAdminClient } from "@/lib/supabase/admin"
import { createClient } from "@/lib/supabase/server"
import {
  changePasswordSchema,
  forgotPasswordSchema,
  loginSchema,
  resetPasswordSchema,
} from "./auth.schema"
import { hasRecoverySession } from "./recovery"

/** Only same-site paths: "/repair-orders" yes, "//evil.com" and "https://…" no. */
function safeNext(value: FormDataEntryValue | null): string {
  const next = typeof value === "string" ? value : ""
  return next.startsWith("/") && !next.startsWith("//") && !next.startsWith("/\\") ? next : "/"
}

export async function signIn(
  _prev: ActionResult<Saved> | null,
  formData: FormData
): Promise<ActionResult<Saved>> {
  const typed = { username: String(formData.get("username") ?? "") }

  const parsed = loginSchema.safeParse({
    username: formData.get("username"),
    password: formData.get("password"),
  })
  if (!parsed.success) {
    return {
      ok: false,
      error: "Check the fields below.",
      fieldErrors: z.flattenError(parsed.error).fieldErrors,
      values: typed,
    }
  }

  const supabase = await createClient()
  const { error } = await supabase.auth.signInWithPassword({
    email: usernameToEmail(parsed.data.username),
    password: parsed.data.password,
  })
  // The database could not be reached at all (not a wrong password): say so instead of "Invalid username or password".
  if (error?.name === "AuthRetryableFetchError") {
    const hint = process.env.NODE_ENV === "development" ? " Is Docker running? Start it with: npx supabase start." : ""
    return { ok: false, error: `We cannot reach the database right now. Try again in a moment.${hint}`, values: typed }
  }
  // One message for "no such user" and "wrong password": do not reveal which usernames exist.
  if (error) return { ok: false, error: "Invalid username or password.", values: typed }

  // A valid login without an active profile (deactivated user) must not get in.
  const user = await loadUser(supabase)
  if (!user) {
    await supabase.auth.signOut({ scope: "local" })
    return {
      ok: false,
      error: "This account is not active. Ask an Admin for help.",
      values: typed,
    }
  }

  // No redirect() here: the form shows the welcome toast and then goes to `next` (see useSuccessToast).
  return { ok: true, data: { message: `Welcome back, ${user.name}.`, next: safeNext(formData.get("next")) } }
}

export async function signOut(): Promise<void> {
  const supabase = await createClient()
  await supabase.auth.signOut({ scope: "local" })
  // No redirect() here: the sidebar shows the "signed out" toast and then goes to the sign-in page.
}

export async function changePassword(
  _prev: ActionResult<Saved> | null,
  formData: FormData
): Promise<ActionResult<Saved>> {
  const user = await requireUser({ allowPasswordChange: true })

  const parsed = changePasswordSchema.safeParse({
    currentPassword: formData.get("currentPassword"),
    newPassword: formData.get("newPassword"),
    confirmPassword: formData.get("confirmPassword"),
  })
  if (!parsed.success) {
    return {
      ok: false,
      error: "Check the fields below.",
      fieldErrors: z.flattenError(parsed.error).fieldErrors,
    }
  }

  const supabase = await createClient()

  // Prove the person at the keyboard knows the current password (a stolen session is not enough).
  const { error: checkError } = await supabase.auth.signInWithPassword({
    email: usernameToEmail(user.username),
    password: parsed.data.currentPassword,
  })
  if (checkError) {
    return {
      ok: false,
      error: "Check the fields below.",
      fieldErrors: { currentPassword: ["The current password is not correct."] },
    }
  }

  const { error } = await supabase.auth.updateUser({ password: parsed.data.newPassword })
  if (error) {
    return { ok: false, error: error.message }
  }

  // The temporary password set by an Admin is gone: lift the "must change password" lock.
  if (user.mustChangePassword) {
    const { error: flagError } = await supabase.rpc("finish_password_change")
    if (flagError) return { ok: false, error: "Your password was changed, but we could not finish. Sign out and sign in again." }
    return { ok: true, data: { message: "Password changed.", next: "/" } }
  }

  return { ok: true, data: { message: "Password changed." } }
}

/**
 * Forgot password, step 1. Takes the email address on the person's employee record (not a
 * username). Always gives the same answer, so nobody can learn which addresses have an account. The lookup, the rate limits and the email run after the response
 * is sent (after()), so the answer also takes the same time either way.
 */
export async function requestPasswordReset(
  _prev: ActionResult | null,
  formData: FormData
): Promise<ActionResult> {
  const parsed = forgotPasswordSchema.safeParse({ email: formData.get("email") })
  if (!parsed.success) {
    return {
      ok: false,
      error: "Check the fields below.",
      fieldErrors: z.flattenError(parsed.error).fieldErrors,
    }
  }

  const email = parsed.data.email
  const requestHeaders = await headers()
  const clientIp =
    requestHeaders.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    requestHeaders.get("x-real-ip") ||
    null

  after(() => sendPasswordResetEmail(email, clientIp))

  return { ok: true, data: undefined }
}

/** Runs after the response. Sends nothing unless exactly one active login has this email. */
async function sendPasswordResetEmail(typedEmail: string, clientIp: string | null) {
  try {
    const appUrl = process.env.APP_URL?.replace(/\/+$/, "")
    if (!appUrl) {
      console.error("Password reset not sent: APP_URL is missing in .env.local.")
      return
    }

    const admin = createAdminClient()
    const { data: rows, error } = await admin.rpc("begin_password_reset", {
      p_email: typedEmail,
      p_client_ip: clientIp ?? "", // "" = unknown
    })
    if (error) {
      console.error(`Password reset lookup failed: ${error.code}.`)
      return
    }
    const request = rows?.[0]
    if (!request || request.outcome !== "pending" || !request.email || !request.username || !request.request_id) return

    // A one-time recovery token for the hidden login email. Supabase does not email it;
    // we send our own link to the person's real address.
    const { data: link, error: linkError } = await admin.auth.admin.generateLink({
      type: "recovery",
      email: usernameToEmail(request.username),
    })
    const tokenHash = link?.properties?.hashed_token
    let sent = false
    if (linkError || !tokenHash) {
      console.error(`Password reset link not created: ${linkError?.code ?? "no token"}.`)
    } else {
      const url = `${appUrl}/auth/confirm?token_hash=${encodeURIComponent(tokenHash)}&type=recovery`
      sent = await sendEmail(passwordResetEmail({ to: request.email, firstName: request.first_name, link: url }))
    }

    await admin.rpc("finish_password_reset", { p_request_id: request.request_id, p_sent: sent })
  } catch (error) {
    console.error(`Password reset failed: ${(error as Error).name}.`)
  }
}

/** Forgot password, step 3: set the new password from the email link's session. */
export async function resetPassword(
  _prev: ActionResult<Saved> | null,
  formData: FormData
): Promise<ActionResult<Saved>> {
  if (!(await hasRecoverySession())) {
    return { ok: false, error: "This reset link has expired. Request a new one." }
  }

  const parsed = resetPasswordSchema.safeParse({
    newPassword: formData.get("newPassword"),
    confirmPassword: formData.get("confirmPassword"),
  })
  if (!parsed.success) {
    return {
      ok: false,
      error: "Check the fields below.",
      fieldErrors: z.flattenError(parsed.error).fieldErrors,
    }
  }

  const supabase = await createClient()
  const user = await loadUser(supabase)
  if (!user) {
    await supabase.auth.signOut({ scope: "local" })
    return { ok: false, error: "This account is not active. Ask an Admin for help." }
  }

  const { error } = await supabase.auth.updateUser({ password: parsed.data.newPassword })
  if (error) {
    return {
      ok: false,
      error:
        error.code === "same_password"
          ? "Choose a password different from your old one."
          : "The password could not be changed. Request a new link and try again.",
    }
  }

  // A reset by email also replaces any temporary password an Admin had set.
  await supabase.rpc("finish_password_change")

  // Anyone else still signed in to this account (another phone or PC) is signed out.
  await supabase.auth.signOut({ scope: "others" })
  return { ok: true, data: { message: "Your password was changed.", next: "/" } }
}
