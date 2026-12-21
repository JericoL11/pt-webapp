import "server-only"
import type { Email } from "./send"

const NAVY = "#0f2742"
const AMBER = "#f59e0b"

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!)
}

/** The reset email: branded HTML plus a plain-text version for mail apps that block HTML. */
export function passwordResetEmail({ to, firstName, link }: { to: string; firstName: string | null; link: string }): Email {
  const hello = firstName ? `Hi ${firstName},` : "Hi,"
  const safeLink = escapeHtml(link)

  const text = [
    hello,
    "",
    "Someone asked to reset the password for your PT Cebu Service login.",
    "Open this link to choose a new password. It works once and expires in 1 hour:",
    link,
    "",
    "If you didn't ask for this, ignore this email. Your password stays the same.",
    "",
    "PT Cebu Service",
  ].join("\n")

  const html = `<!doctype html>
<html><body style="margin:0;padding:0;background:#f1f5f9;font-family:Arial,Helvetica,sans-serif;color:#0f172a">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f1f5f9;padding:24px 0">
<tr><td align="center">
<table role="presentation" width="480" cellpadding="0" cellspacing="0" style="max-width:480px;width:100%;background:#ffffff;border-radius:8px;overflow:hidden">
  <tr><td style="background:${NAVY};padding:18px 24px;border-bottom:4px solid ${AMBER}">
    <span style="color:#ffffff;font-size:18px;font-weight:bold">PT Cebu Service</span>
  </td></tr>
  <tr><td style="padding:24px">
    <p style="margin:0 0 12px;font-size:15px">${escapeHtml(hello)}</p>
    <p style="margin:0 0 20px;font-size:15px;line-height:1.5">Someone asked to reset the password for your PT Cebu Service login. Choose a new password with the button below.</p>
    <p style="margin:0 0 20px"><a href="${safeLink}" style="display:inline-block;background:${NAVY};color:#ffffff;text-decoration:none;font-weight:bold;font-size:15px;padding:12px 20px;border-radius:6px">Choose a new password</a></p>
    <p style="margin:0 0 8px;font-size:13px;color:#475569">The link works once and expires in 1 hour.</p>
    <p style="margin:0 0 20px;font-size:13px;color:#475569">If you didn't ask for this, ignore this email. Your password stays the same.</p>
    <p style="margin:0;font-size:12px;color:#64748b;word-break:break-all">Button not working? Copy this address into your browser:<br>${safeLink}</p>
  </td></tr>
</table>
</td></tr>
</table>
</body></html>`

  return { to, subject: "Reset your PT Cebu Service password", html, text }
}
