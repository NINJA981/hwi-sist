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
export default {
  fetch: async (req: Request, env: Env, ctx: Ctx) => {
    if (req.url.startsWith('http://') && env.SITE_URL.startsWith('https')) return Response.redirect(req.url.replace('http://', 'https://'), 308)
    const r = await withDb(env.HYPERDRIVE.connectionString, async () => (app ??= build(env)).fetch(req, env, ctx as any), p => ctx.waitUntil(p))
    if (due()) ctx.waitUntil(post(env, ctx, 1))
    return r
  },
  scheduled: async (_: unknown, env: Env, ctx: Ctx) => {
    await withDb(env.HYPERDRIVE.connectionString, () => remind(db, env.SITE_URL), p => ctx.waitUntil(p)).catch(e => console.error('Reminders:', e.message))
    return post(env, ctx, 10)
  },
}
