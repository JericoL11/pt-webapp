// Users sign in with a username, but Supabase Auth identifies users by email.
// Each login gets a hidden email derived from its username; nobody types or sees it.
// Keep in step with scripts/create-admin.mjs.
export const LOGIN_EMAIL_DOMAIN = "users.ptcebu.local"

export const USERNAME_PATTERN = /^[A-Za-z0-9._-]{3,30}$/

export function usernameToEmail(username: string) {
  return `${username.trim().toLowerCase()}@${LOGIN_EMAIL_DOMAIN}`
}
