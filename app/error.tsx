"use client"

import { Button } from "@/components/ui/button"

// A database that is off shows up as a failed network call ("fetch failed"); say that plainly.
const OFFLINE = /fetch failed|ECONNREFUSED|Failed to fetch|NetworkError/i

export default function ErrorPage({ error, reset }: { error: Error; reset: () => void }) {
  const offline = OFFLINE.test(error.message ?? "")
  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center gap-4 p-6 text-center">
      <div className="space-y-1">
        <h1 className="text-xl font-semibold">{offline ? "Cannot reach the database" : "Something went wrong"}</h1>
        <p className="text-sm text-muted-foreground">
          {offline
            ? process.env.NODE_ENV === "development"
              ? "The database is not running. Open Docker Desktop, run npx supabase start, then try again."
              : "We cannot reach the database right now. Try again in a moment."
            : error.message || "Please try again."}
        </p>
      </div>
      <Button onClick={reset}>Try again</Button>
    </div>
  )
}
