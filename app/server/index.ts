import { serve } from '@hono/node-server'
import { getConnInfo } from '@hono/node-server/conninfo'
import { serveStatic } from '@hono/node-server/serve-static'
import { readFile } from 'node:fs/promises'
import { createApp, headers, shell } from './app.ts'
import { code } from './auth.ts'
import { openLocal } from './db-local.ts'
import { gmail, remind } from './mail.ts'

process.chdir(new URL('..', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'))
const demo = process.argv.includes('--demo'), port = Number(process.env.PORT ?? (demo ? 8124 : 8125))
const site = process.env.SITE_URL ?? `http://localhost:${port}`, setupKey = code(8)
const db = await openLocal(process.env.DATA_DIR ?? (demo ? 'data/demo' : 'data/club'))
if (demo) await (await import('./sample.ts')).fill(db)
const ts = process.env.TURNSTILE_SITE && process.env.TURNSTILE_SECRET ? { site: process.env.TURNSTILE_SITE, secret: process.env.TURNSTILE_SECRET } : undefined
const app = createApp(db, { site, setupKey, demo, turnstile: ts, send: process.env.MAIL_URL && process.env.MAIL_KEY ? gmail(process.env.MAIL_URL, process.env.MAIL_KEY) : undefined, ip: c => getConnInfo(c).remote.address ?? '?' })

app.use('*', headers)
app.use('/app-assets/*', serveStatic({ root: './dist' }))
const page = async (c: any) => c.html(await shell(db, await readFile('dist/index.html', 'utf8'), c.req.path, site, c.req.header('cookie')))
for (const p of ['/app', '/app/*', '/e', '/e/*', '/t/*', '/apply', '/verify', '/verify/*', '/live/*', '/projects', '/projects/*', '/judge/*', '/find/*', '/my', '/my/*']) app.get(p, page)
app.get('/home', serveStatic({ path: '../prototype/home.html' }))
app.get('/privacy', serveStatic({ path: '../prototype/privacy.html' }))
app.get('/team', c => c.redirect('/team.html'))
app.use('*', serveStatic({ root: '../prototype' }))

serve({ fetch: app.fetch, port, hostname: process.env.HOST ?? '127.0.0.1' }, () => {
  console.log(`HWI SIST ${demo ? '(sample data) ' : ''}is running: ${site}/app`)
  db.one('select 1 from users limit 1').then(u => { if (!u) console.log(`First time here. Setup key: ${setupKey}`) })
})
// the live site does this from its hourly timer
const nudge = () => remind(db, site).catch(e => console.error('Reminders:', e.message))
if (!demo) { nudge(); setInterval(nudge, 36e5) }
const stop = () => db.close().finally(() => process.exit(0))
process.on('SIGINT', stop); process.on('SIGTERM', stop)
