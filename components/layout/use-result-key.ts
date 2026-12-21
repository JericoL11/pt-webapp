import { useState } from "react"

/**
 * A number that goes up every time a form action returns a new result. Give it as `key` to a Switch inside a form.
 * React resets a form after a failed submit and Radix's Switch snaps back to the value it first mounted with, which would
 * silently undo what the person ticked. A new key remounts the Switch with `defaultChecked` taken from the typed values.
 */
export function useResultKey(state: unknown): number {
  const [seen, setSeen] = useState(state)
  const [round, setRound] = useState(0)
  if (state !== seen) {
    setSeen(state)
    setRound(round + 1)
  }
  return round
}
