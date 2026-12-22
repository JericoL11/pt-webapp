// `npm run dev`: picks the database from the git branch.
//   main        -> the live cloud project (reads .env.local, like `next build`)
//   any other   -> the local Docker stack (reads .env.docker.local), so work and tests never touch live data
// Variables set here win over Next's own .env files, so nothing else needs changing.
import { spawn, execFileSync } from "node:child_process"
import { existsSync } from "node:fs"

const branch = execFileSync("git", ["branch", "--show-current"], { encoding: "utf8" }).trim()
const live = branch === "main"

if (live) {
  console.log("\n  Branch main -> LIVE cloud database (.env.local). Do not test or seed here.\n")
} else {
  if (!existsSync(".env.docker.local")) {
    console.error(`\n  Branch ${branch || "(detached)"} uses the local Docker database, but .env.docker.local is missing.`)
    console.error("  Start Docker (npx supabase start) and create it, or switch to main for the live database.\n")
    process.exit(1)
  }
  process.loadEnvFile(".env.docker.local")
  console.log(`\n  Branch ${branch || "(detached)"} -> local Docker database (.env.docker.local).\n`)
}

const next = spawn("npx", ["next", "dev", ...process.argv.slice(2)], { stdio: "inherit", env: process.env })
next.on("exit", (code) => process.exit(code ?? 0))
for (const sig of ["SIGINT", "SIGTERM"]) process.on(sig, () => next.kill(sig))
