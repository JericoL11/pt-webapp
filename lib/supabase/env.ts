// Public Supabase settings. Safe to import anywhere, including Client Components.
// Next.js inlines NEXT_PUBLIC_* values only when they are read as plain `process.env.NAME`,
// so do not turn these into dynamic lookups.
export const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
export const supabasePublishableKey =
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY

export function requirePublicEnv() {
  if (!supabaseUrl || !supabasePublishableKey) {
    throw new Error(
      "Missing NEXT_PUBLIC_SUPABASE_URL or NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY. Copy .env.example to .env.local and fill them in."
    )
  }
  return { url: supabaseUrl, key: supabasePublishableKey }
}
