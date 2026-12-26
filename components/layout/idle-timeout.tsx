"use client"

import { useEffect, useState } from "react"
import {
  AlertDialog, AlertDialogAction, AlertDialogContent, AlertDialogDescription, AlertDialogFooter,
  AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { ACTIVITY_COOKIE, ACTIVITY_COOKIE_OPTIONS, IDLE_LIMIT_MS, IDLE_WARNING_MS, isIdle } from "@/lib/auth/idle"

const EVENTS = ["pointerdown", "pointermove", "keydown", "wheel", "touchstart", "scroll"]

/**
 * How far the server's clock is from this device's. A phone or PC can be set wrong by minutes or hours, and proxy.ts judges the same
 * cookie by the server's clock: without this, a device running ahead was sent to the login page and back in, without end.
 * Worked out once per page load, because `serverNow` is only right at the moment the page arrives.
 */
let clockOffset: number | null = null

/** The time by the server's clock. Every time written to or compared with the cookie uses it, never `Date.now()`. */
function now() {
  return Date.now() + (clockOffset ?? 0)
}

function lastActivity() {
  return document.cookie.split("; ").find((c) => c.startsWith(`${ACTIVITY_COOKIE}=`))?.split("=")[1]
}

function stamp() {
  const { path, maxAge, sameSite } = ACTIVITY_COOKIE_OPTIONS
  document.cookie = `${ACTIVITY_COOKIE}=${now()}; path=${path}; max-age=${maxAge}; samesite=${sameSite}`
}

/** Watches for activity in the signed-in app, warns shortly before the limit and then signs out. */
export function IdleTimeout({ serverNow }: { serverNow: number }) {
  const [warning, setWarning] = useState(false)

  useEffect(() => {
    clockOffset ??= serverNow - Date.now()
    let leaving = false
    let stamped = 0

    // A full page load, not a router push: proxy.ts ends the session, and nothing loaded stays in memory.
    function expire() {
      if (leaving) return
      leaving = true
      window.location.replace("/login?reason=idle")
    }
    function check() {
      const value = lastActivity()
      if (isIdle(value, now())) return expire()
      setWarning(Number(value) > 0 && now() - Number(value) >= IDLE_LIMIT_MS - IDLE_WARNING_MS)
    }
    function onActivity() {
      // Check first: the first touch after a sleeping phone or PC must not restart an expired session.
      if (leaving) return
      if (isIdle(lastActivity(), now())) return expire()
      if (Date.now() - stamped < 5000) return
      stamped = Date.now()
      stamp()
      setWarning(false)
    }

    if (!lastActivity()) stamp()
    check()
    const timer = window.setInterval(check, 5000)
    const options = { capture: true, passive: true }
    for (const event of EVENTS) window.addEventListener(event, onActivity, options)
    document.addEventListener("visibilitychange", check)
    return () => {
      window.clearInterval(timer)
      for (const event of EVENTS) window.removeEventListener(event, onActivity, options)
      document.removeEventListener("visibilitychange", check)
    }
  }, [serverNow])

  return (
    <AlertDialog open={warning}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Are you still there?</AlertDialogTitle>
          <AlertDialogDescription>
            You will be signed out in less than a minute because there has been no activity.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          {/* The click itself counts as activity, which restarts the clock. */}
          <AlertDialogAction onClick={() => { stamp(); setWarning(false) }}>Stay signed in</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
