import "server-only"
import { io } from "next/cache"

/** Today's date in Manila as yyyy-mm-dd. Reads the clock, so it is marked as request-time work first (see nextjs-16.md). */
export async function todayInManila(): Promise<string> {
  await io()
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Manila" }).format(new Date())
}

/** "Good morning", "Good afternoon" or "Good evening" by the hour in Manila. Reads the clock, so it is marked as request-time work first. */
export async function greetingInManila(): Promise<string> {
  await io()
  const hour = Number(new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Manila", hour: "numeric", hour12: false }).format(new Date())) % 24
  return hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening"
}
