import "server-only"
import nodemailer from "nodemailer"

/**
 * Sends one email through the SMTP server in .env.local (Gmail for now:
 * smtp.gmail.com, port 587, a Google app password; some networks block port 465). Returns false instead of throwing,
 * and never logs the recipient or the message body.
 */
export type Email = { to: string; subject: string; html: string; text: string }

function smtpSettings() {
  const host = process.env.SMTP_HOST
  const port = Number(process.env.SMTP_PORT || 465)
  const user = process.env.SMTP_USER
  const pass = process.env.SMTP_PASSWORD
  const from = process.env.EMAIL_FROM || user
  if (!host || !user || !pass || !from) return null
  return { host, port, user, pass, from }
}

export async function sendEmail(email: Email): Promise<boolean> {
  const smtp = smtpSettings()
  if (!smtp) {
    console.error("Email not sent: SMTP_HOST, SMTP_USER, SMTP_PASSWORD or EMAIL_FROM is missing in .env.local.")
    return false
  }

  const transport = nodemailer.createTransport({
    host: smtp.host,
    port: smtp.port,
    secure: smtp.port === 465, // 465 = TLS from the start
    requireTLS: smtp.port !== 465, // 587: must upgrade to TLS (STARTTLS) or nothing is sent
    auth: { user: smtp.user, pass: smtp.pass },
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
    socketTimeout: 20_000,
  })

  try {
    await transport.sendMail({ from: smtp.from, to: email.to, subject: email.subject, html: email.html, text: email.text })
    return true
  } catch (error) {
    const code = (error as { code?: string; responseCode?: number }).code ?? "unknown"
    console.error(`Email not sent: SMTP error ${code}.`)
    return false
  } finally {
    transport.close()
  }
}
