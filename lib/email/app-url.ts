import "server-only"

/**
 * The app's own address, for links in emails, without a slash at the end. On Vercel it is the project's production address, which
 * Vercel sets itself, so a mistyped APP_URL cannot send people (and their one-time token) to another site. Anywhere else, or
 * when Vercel does not expose it, it is APP_URL. Never build it from the request's Host header: the visitor controls that.
 */
export function appUrl(): string | null {
  const vercelHost = process.env.VERCEL_PROJECT_PRODUCTION_URL
  if (vercelHost) return `https://${vercelHost}`
  return process.env.APP_URL?.replace(/\/+$/, "") || null
}
