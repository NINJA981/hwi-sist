// Puts the public story, the team page and the built app into one folder for the host.
import { createHash } from 'node:crypto'
import { cpSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
const CSP = readFileSync('server/app.ts', 'utf8').match(/export const CSP = "(.*)"/)[1]
rmSync('public', { recursive: true, force: true })
cpSync('../prototype', 'public', { recursive: true })
cpSync('dist/app-assets', 'public/app-assets', { recursive: true })
cpSync('dist/index.html', 'public/shell.html')
// Only people who said yes to being public are published. Anyone else's name is removed from the file, not just hidden.
const yes = JSON.parse(readFileSync('public-names.json', 'utf8'))
{
  const p = 'public/team-data.js', src = readFileSync(p, 'utf8'), a = src.indexOf('const PEOPLE=')
  const { PEOPLE, WALL } = new Function(src + ';return{PEOPLE,WALL}')()
  const people = PEOPLE.map(x => yes.includes(x.name) ? x : { team: x.team, role: x.role, does: x.does, name: '', published: false })
  writeFileSync(p, `${src.slice(0, a)}const PEOPLE=${JSON.stringify(people)};\nconst WALL=${JSON.stringify(WALL.filter(n => yes.includes(n)))};\n`)
  for (const n of [...PEOPLE.map(x => x.name), ...WALL].filter(n => !yes.includes(n))) for (const f of ['index.html', 'home.html', 'home.js', 'team.html', 'story.js', 'team.js', 'team-data.js']) if (readFileSync('public/' + f, 'utf8').includes(n)) throw new Error(`A name without permission is in ${f}`)
}
// shared links need full addresses for the picture and the page
const site = readFileSync('wrangler.jsonc', 'utf8').match(/"SITE_URL": "([^"]+)"/)[1]
for (const f of ['index', 'home', 'team']) { const p = `public/${f}.html`; writeFileSync(p, readFileSync(p, 'utf8').replace(/(property="og:(?:url|image)" content=")\//g, `$1${site}/`)) }
// The hand-written pages get each file's fingerprint in its address, so a phone can keep the file for a week and still sees a change at once
const SITE = ['style.css', 'home.css', 'team.css', 'privacy.css', 'seen.js', 'story.js', 'home.js', 'team.js', 'team-data.js', 'crew.js', 'scrollbar.js'], print = f => createHash('sha256').update(readFileSync('public/' + f)).digest('hex').slice(0, 10)
for (const f of ['index', 'home', 'team', 'privacy']) { const p = `public/${f}.html`; writeFileSync(p, readFileSync(p, 'utf8').replace(/(href|src)="\/?([\w-]+\.(?:css|js)|vendor\/[\w.-]+\.js)"/g, (all, a, n) => { if (!SITE.includes(n) && !n.startsWith('vendor/')) throw new Error(`Add ${n} to SITE in assemble.mjs`); return `${a}="/${n}?${print(n)}"` })) }
// Fonts and icons keep their plain names, so give a changed one a new name. The offline page and its helper (sw.js) are never kept.
const keep = (secs, ...paths) => paths.map(p => `${p}\n  Cache-Control: public, max-age=${secs}\n`).join('')
writeFileSync('public/_headers', `/*\n  Content-Security-Policy: ${CSP}\n  Strict-Transport-Security: max-age=31536000\n  X-Content-Type-Options: nosniff\n  Referrer-Policy: same-origin\n/app-assets/*\n  Cache-Control: public, max-age=31536000, immutable\n${keep(31536000, '/vendor/*')}${keep(604800, ...SITE.map(f => '/' + f), '/film/*', '/icons/*', '/favicon.ico', '/apple-touch-icon.png', '/logo.svg', '/og.png')}`)
