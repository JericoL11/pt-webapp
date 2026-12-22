import "server-only"
import { io } from "next/cache"

/** Today's date in Manila as yyyy-mm-dd. Reads the clock, so it is marked as request-time work first (see nextjs-16.md). */
export async function todayInManila(): Promise<string> {
  await io()
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Manila" }).format(new Date())
}
