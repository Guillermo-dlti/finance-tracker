// Generates the VAPID key pair for Web Push and a token for the hourly cron.
//
//   node scripts/generate-vapid-keys.mjs
//
// It only prints to your terminal; nothing is written to disk. Copy:
//   VITE_VAPID_PUBLIC_KEY → .env.local and Vercel (it is public)
//   VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, NOTIFY_CRON_TOKEN → Supabase secrets
// Never commit the private key or the token. Steps in docs/notificaciones.md.

import { webcrypto as crypto } from 'node:crypto'

const base64Url = (bytes) => Buffer.from(bytes).toString('base64url')

const pair = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, [
  'sign',
  'verify',
])
const publicKey = base64Url(new Uint8Array(await crypto.subtle.exportKey('raw', pair.publicKey)))
const privateKey = (await crypto.subtle.exportKey('jwk', pair.privateKey)).d
const cronToken = base64Url(crypto.getRandomValues(new Uint8Array(32)))

console.log(`
Frontend (.env.local and Vercel → Environment Variables):

VITE_VAPID_PUBLIC_KEY=${publicKey}

Supabase secrets (replace <dominio> with the app's Vercel domain):

npx supabase secrets set VAPID_PUBLIC_KEY=${publicKey} VAPID_PRIVATE_KEY=${privateKey} VAPID_SUBJECT=https://<dominio> NOTIFY_CRON_TOKEN=${cronToken}

Supabase Vault (SQL Editor), with the same token:

select vault.create_secret('${cronToken}', 'notify_cron_token');
`)
