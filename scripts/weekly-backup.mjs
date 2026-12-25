// Weekly backup of the LIVE database and its uploaded files, then an email with the result.
//   node scripts/weekly-backup.mjs
// Saves to backups/weekly/<timestamp>/ (git-ignored: client data) and keeps the last 12. It only reads from the cloud.
// Needs Docker Desktop (the CLI runs pg_dump in it) and BACKUP_EMAIL plus the SMTP_* values in .env.local.
import { execFileSync } from "node:child_process"
import { mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs"
import path from "node:path"
import { createClient } from "@supabase/supabase-js"
import nodemailer from "nodemailer"

const root = path.resolve(import.meta.dirname, "..")
process.chdir(root)
process.loadEnvFile(".env.local")
process.env.PATH = `${path.dirname(process.execPath)}:${process.env.PATH}:/usr/local/bin:/Applications/Docker.app/Contents/Resources/bin`

const KEEP = 12
const stamp = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Manila", dateStyle: "short", timeStyle: "medium" })
  .format(new Date()).replace(/[-:]/g, "").replace(" ", "-")
const weekly = path.join(root, "backups", "weekly")
const dir = path.join(weekly, stamp)

const run = (cmd, args) => execFileSync(cmd, args, { stdio: ["ignore", "pipe", "pipe"], timeout: 15 * 60_000 }).toString()
const supabase = (...args) => run("npx", ["--no-install", "supabase", ...args])
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

async function startDocker() {
  const up = () => { try { run("docker", ["info"]); return true } catch { return false } }
  if (up()) return
  run("open", ["-a", "Docker"])
  for (let i = 0; i < 60; i++) { await sleep(5000); if (up()) return }
  throw new Error("Docker Desktop did not start within 5 minutes.")
}

const BUCKET = "expense-attachments"

/** Downloads every file of the bucket (one folder per expense). Any error stops the backup. */
async function downloadFiles(target) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const bucket = createClient(url, process.env.SUPABASE_SECRET_KEY, { auth: { persistSession: false } }).storage.from(BUCKET)
  const list = async (folder) => {
    const all = []
    for (let offset = 0; ; offset += 1000) {
      const { data, error } = await bucket.list(folder, { limit: 1000, offset })
      if (error) throw new Error(`Listing the uploaded files failed: ${error.message}`)
      all.push(...data)
      if (data.length < 1000) return all
    }
  }
  let count = 0
  const walk = async (folder) => {
    for (const item of await list(folder)) {
      const name = folder ? `${folder}/${item.name}` : item.name
      if (!item.id) { await walk(name); continue } // a folder has no id
      const { data, error } = await bucket.download(name)
      if (error) throw new Error(`Downloading an uploaded file failed: ${error.message}`)
      const file = path.join(target, name)
      mkdirSync(path.dirname(file), { recursive: true })
      writeFileSync(file, Buffer.from(await data.arrayBuffer()))
      count++
    }
  }
  await walk("")
  return count
}

async function backUp() {
  await startDocker()
  mkdirSync(dir, { recursive: true })
  const schema = path.join(dir, "schema.sql")
  const data = path.join(dir, "data.sql")
  supabase("db", "dump", "--remote", "-f", schema)
  supabase("db", "dump", "--remote", "--data-only", "--use-copy", "-f", data)
  if (!readFileSync(schema, "utf8").includes("CREATE TABLE")) throw new Error("The schema file has no tables.")
  const sql = readFileSync(data, "utf8")
  if (!sql.includes('COPY "public"."profiles"') || !sql.includes('COPY "auth"."users"')) throw new Error("The data file is missing tables.")

  // Uploaded receipts and photos, read through the Storage API (the CLI's recursive listing returns only the folder names).
  const files = path.join(dir, "files")
  mkdirSync(files)
  const copied = await downloadFiles(files)

  // Only folders this script made (by their name) are ever removed.
  const old = readdirSync(weekly).filter((n) => /^\d{8}-\d{6}$/.test(n)).sort().slice(0, -KEEP)
  for (const name of old) rmSync(path.join(weekly, name), { recursive: true })

  const size = (file) => `${Math.round(statSync(file).size / 1024)} KB`
  return [`Saved in: ${dir}`, `Database structure: ${size(schema)}`, `Data: ${size(data)}`, `Uploaded files: ${copied}`].join("\n")
}

async function email(subject, text) {
  const { SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASSWORD, EMAIL_FROM, BACKUP_EMAIL } = process.env
  if (!BACKUP_EMAIL) throw new Error("BACKUP_EMAIL is not set in .env.local.")
  const port = Number(SMTP_PORT || 465)
  const transport = nodemailer.createTransport({
    host: SMTP_HOST, port, secure: port === 465, requireTLS: port !== 465, auth: { user: SMTP_USER, pass: SMTP_PASSWORD },
  })
  await transport.sendMail({ from: EMAIL_FROM || SMTP_USER, to: BACKUP_EMAIL, subject, text })
  transport.close()
}

let subject, text
try {
  text = await backUp()
  subject = "PT Cebu backup done"
} catch (error) {
  if (statSync(dir, { throwIfNoEntry: false })) rmSync(dir, { recursive: true })
  // The CLI's own output can hold connection details: it stays in the log on this Mac, never in the email.
  console.error(error.stderr?.toString() || error.message)
  subject = "PT Cebu backup FAILED"
  text = `The backup did not finish. See ~/Library/Logs/ptcebu-weekly-backup.log on the Mac.`
  process.exitCode = 1
}
console.log(new Date().toISOString(), subject)
await email(subject, text)
console.log("Email sent.")
