import { createApp, headers, shell } from './app.ts'
import { db, withDb } from './db-pg.ts'
import { deliver, due, gmail, remind } from './mail.ts'

type Env = { HYPERDRIVE: { connectionString: string }; SITE_URL: string; SETUP_KEY?: string; TURNSTILE_SITE?: string; TURNSTILE_SECRET?: string; MAIL_URL?: string; MAIL_KEY?: string; ASSETS: { fetch: (r: Request | URL | string) => Promise<Response> } }
const sender = (env: Env) => env.MAIL_URL && env.MAIL_KEY ? gmail(env.MAIL_URL, env.MAIL_KEY) : undefined
/** The empty page every address starts from. It only changes with a new version, which starts fresh, so it's read once. */
let page = ''
let app: ReturnType<typeof createApp> | undefined
const build = (env: Env) => {
  // Cloudflare sets cf-connecting-ip itself, so a visitor can't fake it.
  const a = createApp(db, { site: env.SITE_URL, setupKey: env.SETUP_KEY ?? '', send: sender(env), ip: c => c.req.header('cf-connecting-ip') ?? '?', turnstile: env.TURNSTILE_SITE && env.TURNSTILE_SECRET ? { site: env.TURNSTILE_SITE, secret: env.TURNSTILE_SECRET } : undefined })
  a.use('*', headers)
  a.get('*', async c => { if (!page) { const r = await env.ASSETS.fetch(new URL('/shell', c.req.url)), t = await r.text(); if (!r.ok) return c.text('Try again in a moment.', 503); page = t } c.header('X-Robots-Tag', /^\/(app|t|verify|live|judge|find|my)\b/.test(c.req.path) ? 'noindex' : 'all'); return c.html(await shell(db, page, c.req.path, env.SITE_URL, c.req.header('cookie')), /^\/(app|e|t|apply|verify|live|projects|judge|find|my)(\/|$)/.test(c.req.path) ? 200 : 404) })
  return a
}
type Ctx = { waitUntil: (p: Promise<unknown>) => void }
/** Sends what's waiting. It never fails a request: anything left over goes with the next hourly run. */
const post = (env: Env, ctx: Ctx, rounds: number) => {
  const send = sender(env)
  return !send ? Promise.resolve() : withDb(env.HYPERDRIVE.connectionString, async () => { while (rounds-- && (await deliver(db, send)).more); }, p => ctx.waitUntil(p)).catch(e => console.error('Email:', e.message))
}
const films = new Map<string, ArrayBuffer>()   // kept whole, so a phone asking for one in many parts doesn't load it again each time
/** iPhones only play a video from a server that can send part of a file, and the file host always sends all of it. */
const film = async (req: Request, env: Env) => {
  const h = new Headers(req.headers); h.delete('range'); const all = await env.ASSETS.fetch(new Request(req.url, { method: req.method, headers: h })), out = new Headers(all.headers); out.set('Accept-Ranges', 'bytes')
  const m = /^bytes=(\d*)-(\d*)$/.exec(req.headers.get('range') ?? ''); if (all.status != 200 || req.method != 'GET' || !m || !m[1] && !m[2]) return new Response(all.body, { status: all.status, headers: out })
  const path = new URL(req.url).pathname, held = films.get(path), b = held ?? await all.arrayBuffer(); if (held) await all.body?.cancel(); else films.set(path, b)
  const n = b.byteLength, from = m[1] ? +m[1] : Math.max(0, n - +m[2]), to = m[1] && m[2] ? Math.min(+m[2], n - 1) : n - 1
  if (from > to) return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${n}` } })
  out.set('Content-Range', `bytes ${from}-${to}/${n}`); out.set('Content-Length', String(to - from + 1)); return new Response(new Uint8Array(b, from, to - from + 1), { status: 206, headers: out })
}
export default {
  fetch: async (req: Request, env: Env, ctx: Ctx) => {
    if (req.url.startsWith('http://') && env.SITE_URL.startsWith('https')) return Response.redirect(req.url.replace('http://', 'https://'), 308)
    if (new URL(req.url).pathname.startsWith('/film/')) return film(req, env)
    const r = await withDb(env.HYPERDRIVE.connectionString, async () => (app ??= build(env)).fetch(req, env, ctx as any), p => ctx.waitUntil(p))
    if (due()) ctx.waitUntil(post(env, ctx, 1))
    return r
  },
  scheduled: async (_: unknown, env: Env, ctx: Ctx) => {
    await withDb(env.HYPERDRIVE.connectionString, () => remind(db, env.SITE_URL), p => ctx.waitUntil(p)).catch(e => console.error('Reminders:', e.message))
    return post(env, ctx, 10)
  },
}
