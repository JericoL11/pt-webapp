"use client"

import { useTransition } from "react"
import { Button } from "@/components/ui/button"
import { Spinner } from "@/components/ui/spinner"

// A database that is off or too slow shows up as a failed network call; say that plainly.
const OFFLINE = /fetch failed|ECONNREFUSED|Failed to fetch|NetworkError|took too long/i

type Props = {
  error: Error & { digest?: string }
  /** Asks the server again. (`reset` only draws the same failed answer again.) */
  retry: () => void
}

export default function ErrorPage({ error, retry }: Props) {
  const [trying, startTrying] = useTransition()
  const development = process.env.NODE_ENV === "development"
  const offline = OFFLINE.test(error.message ?? "")
  // The live app hides the text of a server error and sends only a digest, so the reason is not known here.
  const hidden = !development && Boolean(error.digest)

  let title = "Something went wrong"
  let text = error.message || "Please try again."
  if (hidden) {
    title = "This page could not be loaded"
    text = "The database may be slow or out of reach right now. Try again in a moment."
  } else if (offline) {
    title = "Cannot reach the database"
    text = development
      ? "The database is not answering. Open Docker Desktop, run npx supabase start, then try again."
      : "We cannot reach the database right now. Try again in a moment."
  }

  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center gap-4 p-6 text-center">
      <div role="alert" className="space-y-1">
        <h1 className="text-xl font-semibold">{title}</h1>
        <p className="text-sm text-muted-foreground">{text}</p>
      </div>
      <Button onClick={() => startTrying(() => retry())} disabled={trying}>
        {trying ? <Spinner /> : null}
        {trying ? "Trying again…" : "Try again"}
      </Button>
    </div>
  )
}
