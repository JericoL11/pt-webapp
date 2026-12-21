import ws from "ws"
import type { SupabaseClientOptions } from "@supabase/supabase-js"

type Realtime = NonNullable<SupabaseClientOptions<"public">["realtime"]>

/**
 * Node 20 has no built-in WebSocket and supabase-js refuses to create a client without one,
 * even though this app never uses Realtime. When the runtime has no WebSocket, hand the
 * client the `ws` package; on Node 22+ this is an empty object and does nothing.
 *
 * Server-side only (proxy, Server Components, Server Actions). After upgrading to Node 22
 * this file, the `ws` package and its imports can be deleted.
 */
export const websocketFallback: { realtime?: Realtime } =
  typeof WebSocket === "undefined"
    ? { realtime: { transport: ws as unknown as Realtime["transport"] } }
    : {}
