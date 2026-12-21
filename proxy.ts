import { NextResponse, type NextRequest } from "next/server"
import { updateSession } from "@/lib/supabase/proxy"

/**
 * Optimistic gate: refreshes the session cookie and sends signed-out visitors to /login.
 * It is NOT the security boundary. Every page, Server Action and Route Handler re-checks the
 * user through lib/dal, and Postgres RLS checks the role again.
 */
/** Pages a signed-out visitor may open. /reset-password needs the session the email link starts. */
const PUBLIC_PATHS = new Set(["/login", "/forgot-password", "/auth/confirm"])

export async function proxy(request: NextRequest) {
  const { response, signedIn } = await updateSession(request)
  const { pathname, search } = request.nextUrl

  if (!signedIn && !PUBLIC_PATHS.has(pathname)) {
    const url = request.nextUrl.clone()
    url.pathname = "/login"
    url.search = ""
    if (pathname !== "/") url.searchParams.set("next", pathname + search)

    const redirect = NextResponse.redirect(url)
    // keep any cookie changes made while refreshing
    for (const cookie of response.cookies.getAll()) redirect.cookies.set(cookie)
    return redirect
  }

  return response
}

export const config = {
  matcher: [
    // everything except Next.js internals and static files
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)",
  ],
}
