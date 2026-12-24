import { randomBytes, timingSafeEqual, createHash } from 'node:crypto'
import type { Q } from './db.ts'

export const token = () => randomBytes(32).toString('base64url')
export const sha = (s: string) => createHash('sha256').update(s).digest('hex')
// no 0/O or 1/I, so a code can be read out loud at the door
export const code = (n = 12) => Array.from(randomBytes(n), b => '23456789ABCDEFGHJKLMNPQRSTUVWXYZ'[b % 32]).join('')
// The slow, guess-resistant part (600,000 rounds of PBKDF2) runs in the browser, because the free host allows
// 10 ms of work per request. What arrives here is that 256-bit result, never the password. It is hashed again
// with a random salt, so a leaked database can't be used to sign in, and guessing still costs the full rounds.
export const KEY = /^[A-Za-z0-9_-]{43}$/
export const hash = (key: string) => { const s = token(); return s + ':' + sha(s + key) }
// compared against when there is no such account; Workers can't make random values while loading
const dummy = 'x:' + sha('nobody')
export function check(key: string, stored?: string | null) {
  const [s, h] = (stored || dummy).split(':')
  return timingSafeEqual(Buffer.from(sha(s + key)), Buffer.from(h)) && !!stored
}
const seen = new Map<string, { n: number; until: number }>()
/** Counts reads in memory, for screens that refresh by themselves. It's looser than limited() because each server counts alone, so never use it for passwords or anything that writes. */
export function hurried(key: string, max: number, now = Date.now()) {
  if (seen.size > 5000) for (const [k, v] of seen) if (v.until < now) seen.delete(k)
  if (seen.size > 20000) seen.clear()
  const v = seen.get(key); if (!v || v.until < now) { seen.set(key, { n: 1, until: now + 6e4 }); return max < 1 }
  return ++v.n > max
}
/** Counts tries in the database, because separate servers don't share memory. */
export async function limited(q: Q, key: string, max: number) {
  const r = await q.one(`insert into limits as l values($1,1,now()+interval '1 minute') on conflict(key) do update set n=case when l.until<now() then 1 else l.n+1 end,until=case when l.until<now() then now()+interval '1 minute' else l.until end returning n`, [sha(key)])
  return r!.n > max
}
