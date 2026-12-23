/**
 * Read the sender address for sign-in emails from `EMAIL_FROM`.
 *
 * Resend refuses a `from` that is not `email@example.com` or `Name <email@example.com>`,
 * and the sign-in then fails with nothing on the page to say why. The usual cause is the
 * value pasted into the host with the quotes from `.env.example`, which the host keeps
 * as part of the value. So the value is trimmed, one pair of wrapping quotes is removed,
 * and the result is checked here, where the mistake can be reported clearly.
 */

export type EmailFromResult = { ok: true; value: string } | { ok: false; error: string }

const QUOTE_PAIRS: Array<[string, string]> = [
  ['"', '"'],
  ["'", "'"],
  ['\u201C', '\u201D'],
  ['\u2018', '\u2019'],
]

// A plain address: something@domain.tld, with no spaces or angle brackets.
const ADDRESS = /^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>".]+$/
// A display name followed by an address in angle brackets.
const NAMED = /^([^<>]*\S)\s*<([^<>\s]+)>$/

export function parseEmailFrom(raw: string | undefined): EmailFromResult {
  let value = (raw ?? '').trim()
  for (const [open, close] of QUOTE_PAIRS) {
    if (value.length >= 2 && value.startsWith(open) && value.endsWith(close)) {
      value = value.slice(open.length, value.length - close.length).trim()
      break
    }
  }

  if (!value) return { ok: false, error: 'EMAIL_FROM is not set.' }

  const named = NAMED.exec(value)
  const address = named ? named[2]! : value
  if (!ADDRESS.test(address)) {
    return {
      ok: false,
      error: `EMAIL_FROM must look like "email@example.com" or "Name <email@example.com>", without quotes. Got: ${JSON.stringify(raw)}`,
    }
  }

  return { ok: true, value: named ? `${named[1]!} <${address}>` : address }
}
