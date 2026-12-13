#!/usr/bin/env node
// Sends a parser fixture to the deployed import-email function, replacing the
// invented last-four digits with real ones given as arguments. The real values
// only live in memory: nothing is written to disk and the body is not printed.
//
// Usage:
//   npm run import:test -- <fixture> [1111=XXXX ...] [--message-id <id>]
//
//   <fixture>          file name in the Santander fixtures folder
//                      (e.g. credit-purchase.txt) or a path to a file
//   1111=XXXX          replace the invented last four 1111 with XXXX
//   --message-id <id>  reuse an id, to check the "duplicate" answer
//
// Needs FUNCTION_URL and IMPORT_TOKEN, from the environment or .env.local
// (ignored by git; without the VITE_ prefix they never reach the frontend).
//
// Test transactions get a message id starting with "test-": discard them in
// "Por revisar" when done.

import { existsSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'

const FIXTURES = resolve(
  import.meta.dirname,
  '../supabase/functions/import-email/parsers/fixtures/santander',
)

function fail(message) {
  console.error(`Error: ${message}`)
  process.exit(1)
}

if (existsSync('.env.local')) process.loadEnvFile('.env.local')
const url = process.env.FUNCTION_URL
const token = process.env.IMPORT_TOKEN
if (!url || !token) fail('faltan FUNCTION_URL e IMPORT_TOKEN (en el entorno o en .env.local).')

const args = process.argv.slice(2)
let fixture
let messageId = `test-${new Date().toISOString().slice(0, 10)}-${Math.random().toString(36).slice(2, 10)}`
const replacements = []

for (let i = 0; i < args.length; i++) {
  const arg = args[i]
  if (arg === '--message-id') {
    messageId = args[++i]
    if (!messageId) fail('--message-id necesita un valor.')
  } else if (/^\d{4}=\d{4}$/.test(arg)) {
    const [from, to] = arg.split('=')
    replacements.push([from, to])
  } else if (!fixture) {
    fixture = arg
  } else {
    fail(`argumento no reconocido: ${arg}`)
  }
}
if (!fixture) fail('indica el fixture, por ejemplo: npm run import:test -- credit-purchase.txt 1111=1234')

const path = existsSync(fixture) ? fixture : join(FIXTURES, fixture)
if (!existsSync(path)) fail(`no existe el fixture ${fixture}`)

const raw = readFileSync(path, 'utf8')
const match = /^Subject:(.*)\r?\n\r?\n([\s\S]*)$/.exec(raw)
if (!match) fail('el fixture debe empezar con una línea "Subject: …" y una línea en blanco.')

let subject = match[1].trim()
let body = match[2]
for (const [from, to] of replacements) {
  const pattern = new RegExp(`\\b${from}\\b`, 'g')
  if (!pattern.test(body)) fail(`la terminación ${from} no aparece en el fixture`)
  body = body.replace(pattern, to)
  subject = subject.replace(pattern, to)
}

const response = await fetch(url, {
  method: 'POST',
  headers: { 'content-type': 'application/json', 'x-import-token': token },
  body: JSON.stringify({ messageId, receivedAt: new Date().toISOString(), subject, body }),
})

console.log(`messageId: ${messageId}`)
console.log(`HTTP ${response.status}: ${await response.text()}`)
