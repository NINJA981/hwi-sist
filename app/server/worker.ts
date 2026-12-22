import { createApp, headers, shell, teamData } from './app.ts'
import { db, withDb } from './db-pg.ts'

type Env = { HYPERDRIVE: { connectionString: string }; SITE_URL: string; SETUP_KEY?: string; TURNSTILE_SITE?: string; TURNSTILE_SECRET?: string; ASSETS: { fetch: (r: Request | URL | string) => Promise<Response> } }
let app: ReturnType<typeof createApp> | undefined
const build = (env: Env) => {
  // Cloudflare sets cf-connecting-ip itself, so a visitor can't fake it.
  const a = createApp(db, { site: env.SITE_URL, setupKey: env.SETUP_KEY ?? '', ip: c => c.req.header('cf-connecting-ip') ?? '?', turnstile: env.TURNSTILE_SITE && env.TURNSTILE_SECRET ? { site: env.TURNSTILE_SITE, secret: env.TURNSTILE_SECRET } : undefined })
  a.use('*', headers)
  a.get('/team-data.js', async c => { const base = await (await env.ASSETS.fetch(new URL('/team-data-base.js', c.req.url))).text(); c.header('Content-Type', 'text/javascript; charset=utf-8'); c.header('Cache-Control', 'public, max-age=60'); return c.body(await teamData(db, base)) })
  a.get('*', async c => { const r = await env.ASSETS.fetch(new URL('/shell', c.req.url)); c.header('X-Robots-Tag', /^\/(app|t|verify)\b/.test(c.req.path) ? 'noindex' : 'all'); return c.html(await shell(db, await r.text(), c.req.path, env.SITE_URL), /^\/(app|e|t|apply|verify)(\/|$)/.test(c.req.path) ? 200 : 404) })
  return a
}
export default { fetch: (req: Request, env: Env, ctx: { waitUntil: (p: Promise<unknown>) => void }) => withDb(env.HYPERDRIVE.connectionString, async () => (app ??= build(env)).fetch(req, env, ctx as any), p => ctx.waitUntil(p)) }
