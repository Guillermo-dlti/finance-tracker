// Decides whether a Santander email the parser did not recognize is a notice
// that is not a transaction (promotions, statements, other notices), so it can
// be logged as ignored instead of showing up as "not recognized".
//
// It errs on the side of "not recognized": every Santander transaction email
// seen so far names an account or card ending ("terminación 1111", "**1111").
// An email with an ending is only ignored when its subject is a known notice,
// so a new kind of transaction (an ATM withdrawal, say) still shows up in the
// app to fix the parser.

import { flatten } from './parsers/santander.ts'

// "terminación 1111", "terminacion: **1111" (flatten drops the mask).
const ENDING = /terminaci[oó]n\s*:?\s*\d{4}\b/i
// A masked number like "**1111" or "****1111".
const MASKED = /\*{2,}\s*\d{4}\b/

// Subjects of notices that are never transactions.
const KNOWN_NOTICES = [/estado de cuenta/i, /promoci[oó]n/i]

export function isNotMovement(subject: string, text: string): boolean {
  if (KNOWN_NOTICES.some((re) => re.test(subject))) return true
  if (MASKED.test(text) || MASKED.test(subject)) return false
  return !ENDING.test(flatten(`${subject} ${text}`))
}
