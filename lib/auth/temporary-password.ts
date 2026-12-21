import "server-only"
import { randomInt } from "node:crypto"

// No 0/O, 1/l/I: the password is read from a screen and typed or told to someone.
const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789"

/** A random temporary password, e.g. "Kq7mWx3Pzd4R". Shown to the Admin once; never stored. */
export function generateTemporaryPassword(length = 12): string {
  let out = ""
  for (let i = 0; i < length; i++) out += ALPHABET[randomInt(ALPHABET.length)]
  return out
}
