// Users sign in with a username, but Supabase Auth identifies users by email.
// Each login gets a hidden email derived from its username; nobody types or sees it.
// Keep in step with scripts/create-admin.mjs.
export const LOGIN_EMAIL_DOMAIN = "users.ptcebu.local"

export const USERNAME_PATTERN = /^[A-Za-z0-9._-]{3,30}$/

export function usernameToEmail(username: string) {
  return `${username.trim().toLowerCase()}@${LOGIN_EMAIL_DOMAIN}`
}

/**
 * The username an employee gets: the first name in lower case (letters and digits only) followed by the number of the
 * employee number, so Felix with EMP-0212 is "felix212". The same number is never given twice, but a mechanic and an
 * office employee can share one (MEC-0043, EMP-0043), so the caller adds a letter when the name is taken.
 */
export function suggestUsername(firstName: string, employeeNo: string) {
  const name = firstName
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "")
    .slice(0, 20) || "user"
  const digits = employeeNo.replace(/\D/g, "").replace(/^0+/, "") || "0"
  return `${name}${digits}`
}
