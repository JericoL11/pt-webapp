// Creates the first Admin login. Run once, after `npx supabase db push`:
//   npm run create-admin          (cloud project, reads .env.local)
//   ADMIN_PASSWORD=… npm run create-admin:local   (local Docker stack, reads .env.development.local)
// Reads from .env.local: NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SECRET_KEY,
// ADMIN_USERNAME (default "Admin") and ADMIN_PASSWORD.
// Remove ADMIN_PASSWORD from .env.local afterwards and change the password in the app.

const LOGIN_EMAIL_DOMAIN = "users.ptcebu.local" // same as lib/auth/username.ts

const url = process.env.NEXT_PUBLIC_SUPABASE_URL
const secretKey = process.env.SUPABASE_SECRET_KEY
const username = (process.env.ADMIN_USERNAME || "Admin").trim()
const password = process.env.ADMIN_PASSWORD

function fail(message) {
  console.error(`create-admin: ${message}`)
  process.exit(1)
}

if (!url || !secretKey) fail("NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SECRET_KEY must be set in the env file this script was started with.")
if (!password) fail("ADMIN_PASSWORD must be set in the env file this script was started with.")
if (!/^[A-Za-z0-9._-]{3,30}$/.test(username)) fail("ADMIN_USERNAME may use letters, digits, . _ - (3 to 30 characters).")

// Plain fetch instead of supabase-js, so the script runs on any Node version.
async function call(method, path, body) {
  const res = await fetch(`${url}${path}`, {
    method,
    headers: { apikey: secretKey, Authorization: `Bearer ${secretKey}`, "Content-Type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
  })
  const data = await res.json().catch(() => ({}))
  return res.ok ? { data } : { error: data.msg || data.message || data.error_description || `HTTP ${res.status}` }
}

const created = await call("POST", "/auth/v1/admin/users", {
  email: `${username.toLowerCase()}@${LOGIN_EMAIL_DOMAIN}`,
  password,
  email_confirm: true,
  user_metadata: { username },
})
if (created.error) fail(`could not create the login: ${created.error}`)

const profile = await call("POST", "/rest/v1/rpc/bootstrap_admin", {
  p_user_id: created.data.id,
  p_username: username,
  p_first_name: "System",
  p_last_name: "Administrator",
})
if (profile.error) {
  // Undo the Auth user so the script can be run again.
  await call("DELETE", `/auth/v1/admin/users/${created.data.id}`)
  fail(`could not create the Admin profile: ${profile.error}`)
}

console.log(`create-admin: Admin login "${username}" created. Remove ADMIN_PASSWORD from .env.local.`)
