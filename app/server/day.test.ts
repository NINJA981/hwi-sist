import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { createApp } from './app.ts'
import { hurried } from './auth.ts'
import { type Db, type Row } from './db.ts'
import { openLocal } from './db-local.ts'

const PW = 'a'.repeat(43), jar: Record<string, string> = {}, ids: Record<string, number> = {}
let db: Db, app: ReturnType<typeof createApp>, posted: ReturnType<typeof createApp>
async function call(who: string | null, method: string, path: string, body?: unknown, a = app) {
  const r = await a.request('/api' + path, { method, headers: { 'x-hwi': '1', 'content-type': 'application/json', ...(who ? { cookie: jar[who] } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) })
  const text = await r.text(); let d: any; try { d = JSON.parse(text) } catch { d = text }
  return { s: r.status, d, cookie: r.headers.get('set-cookie')?.split(';')[0] }
}
const ok = async (...a: Parameters<typeof call>) => { const r = await call(...a); assert.equal(r.s, 200, `${a[1]} ${a[2]}: ${JSON.stringify(r.d)}`); return r.d }
const no = async (s: number, ...a: Parameters<typeof call>) => { const r = await call(...a); assert.equal(r.s, s, `${a[1]} ${a[2]}: ${JSON.stringify(r.d)}`); return r.d.error as string }
const soon = (h: number) => new Date(Date.now() + h * 36e5).toISOString()
const join = async (key: string, role: string, team: string | null) => { const r = await ok('pres', 'POST', '/people', { name: key, email: `${key}@example.com`, role, team, title: '' }), a = await call(null, 'POST', '/public/invite/' + r.link.split('/').pop(), { password: PW }); jar[key] = a.cookie!; ids[key] = (await ok(key, 'GET', '/me')).me.id }
let n = 0
/** A live event with these teams checked in. Returns the first ticket code of each. */
async function liveEvent(teams: string[][], x: object = {}) {
  const e = await ok('pres', 'POST', '/events', { title: 'Hack ' + ++n, about: 'About it', summary: 's', starts_at: soon(48), place: 'Hall', capacity: 50, team: 'events', team_min: 1, team_max: 4, opens_at: soon(-1), closes_at: soon(24), checklist: false, ...x })
  await db.all('insert into polls(event_id,yes,no,closed) values($1,2,1,true) on conflict(event_id) do update set closed=true', [e.id]); for (const to of ['proposed', 'approved', 'open']) await ok('pres', 'POST', `/events/${e.id}/move`, { to })
  const t: string[] = []
  for (const l of teams) { const r = await ok(null, 'POST', `/public/events/${e.slug}/register`, { team_name: 'Team ' + l[0], people: l.map(p => ({ name: p, email: p + '@example.com' })), answers: {}, idem: randomUUID() }); t.push(r.tickets[0].code); for (const k of r.tickets) await ok('pres', 'POST', `/events/${e.id}/checkin`, { code: k.code }) }
  await ok('pres', 'POST', `/events/${e.id}/move`, { to: 'live' }); return { e, t }
}
const P = { title: 'Lamp', line: 'Turns on', about: '', demo: '', repo: '', video: '', drive: '', tags: [], looking: '', contact: '', publish: true }

before(async () => {
  db = await openLocal(); const o = { site: 'http://test', setupKey: 'KEY', ip: () => String(n) }
  app = createApp(db, o); posted = createApp(db, { ...o, send: async l => ({ sent: l.map(x => x.id), bad: [], left: 99 }) })
  jar.pres = (await call(null, 'POST', '/public/setup', { key: 'KEY', name: 'P', email: 'pres@example.com', password: PW })).cookie!
  await join('lead', 'lead', 'content'); await join('mem', 'member', 'design'); await join('vol', 'volunteer', 'events')
})
after(() => db.close())

test('content: from idea to posted, with a lead’s yes in between', async () => {
  const p = await ok('mem', 'POST', '/content', { title: 'Hello', platforms: ['instagram', 'x'] }); assert.equal(p.stage, 'idea')
  const mv = (who: string, to: string) => call(who, 'POST', `/content/${p.id}/move`, { to })
  assert.match((await mv('mem', 'review')).d.error, /no caption for instagram, x/)
  assert.equal((await ok('mem', 'PATCH', '/content/' + p.id, { captions: { instagram: 'Hi', x: 'Hi' } })).stage, 'draft')
  assert.equal((await mv('mem', 'review')).s, 200); assert.equal((await mv('mem', 'approved')).s, 403); assert.equal((await mv('lead', 'posted')).s, 409)
  assert.ok((await ok('lead', 'GET', '/today')).waiting.some((w: Row) => w.kind == 'content' && w.id == p.id))
  assert.match((await mv('lead', 'approved')).d.error, /Pick when/); await ok('mem', 'PATCH', '/content/' + p.id, { post_at: soon(5) })
  assert.equal((await mv('lead', 'approved')).d.approved_by, ids.lead)
  assert.equal((await ok('mem', 'PATCH', '/content/' + p.id, { owner: ids.mem })).stage, 'approved', 'who posts it isn’t what was approved')
  const again = await ok('mem', 'PATCH', '/content/' + p.id, { captions: { instagram: 'Changed', x: 'Hi' } }); assert.equal(again.stage, 'review'); assert.equal(again.approved_by, null)
  await mv('lead', 'approved'); assert.ok((await mv('mem', 'posted')).d.posted_at)
  await no(409, 'mem', 'PATCH', '/content/' + p.id, { title: 'x' }); await ok('mem', 'PATCH', '/content/' + p.id, { links: { instagram: 'https://instagram.com/p/x' } }); assert.equal((await mv('mem', 'draft')).s, 403)
  await no(403, 'vol', 'GET', '/content'); await no(401, null, 'GET', '/content')
  await ok('mem', 'POST', `/content/${p.id}/talk`, { body: 'nice' }); assert.equal((await ok('lead', 'GET', `/content/${p.id}/talk`))[0].name, 'mem')
})
test('content: pictures are Google Drive links and nothing else', async () => {
  for (const drive of ['https://example.com/a.png', 'http://drive.google.com/x', 'https://drive.google.com.evil.com/x', 'data:image/png;base64,AAAA']) await no(400, 'mem', 'POST', '/content', { title: 'x', drive })
  await ok('mem', 'DELETE', '/content/' + (await ok('mem', 'POST', '/content', { title: 'x', drive: 'https://drive.google.com/file/d/abc/view' })).id)
  await no(403, 'mem', 'DELETE', '/content/' + (await ok('lead', 'POST', '/content', { title: 'y' })).id)
})
test('content: approving an event plans its posts, and they follow it when it moves', async () => {
  const e = await ok('pres', 'POST', '/events', { title: 'Planned', about: 'About it', summary: 's', starts_at: '2099-05-20T12:30:00Z', ends_at: '2099-05-21T12:30:00Z', place: 'Hall', capacity: 5, team: 'events', checklist: false })
  const mine = async () => (await ok('mem', 'GET', '/content')).list.filter((p: Row) => p.event_id == e.id)
  assert.equal((await mine()).length, 0); await db.all('insert into polls(event_id,yes,no,closed) values($1,2,1,true) on conflict(event_id) do update set closed=true', [e.id]); for (const to of ['proposed', 'approved']) await ok('pres', 'POST', `/events/${e.id}/move`, { to })
  let l = await mine(); assert.equal(l.length, 8); const by = (t: string) => l.find((p: Row) => p.title == t)
  assert.equal(new Date(by('It’s tomorrow').post_at).toISOString(), '2099-05-19T12:30:00.000Z', '6 pm in India the day before'); assert.equal(new Date(by('The winners').post_at).toISOString(), '2099-05-22T06:30:00.000Z', 'counted from the end')
  await ok('mem', 'PATCH', '/content/' + by('Announce it').id, { post_at: '2099-05-01T10:00:00Z' })
  await ok('pres', 'PATCH', '/events/' + e.id, { starts_at: '2099-06-20T12:30:00Z', ends_at: '2099-06-21T12:30:00Z' }); l = await mine()
  assert.equal(new Date(by('It’s tomorrow').post_at).toISOString(), '2099-06-19T12:30:00.000Z'); assert.equal(new Date(by('Announce it').post_at).toISOString(), '2099-05-01T10:00:00.000Z', 'a date picked by hand stays')
  assert.equal((await ok('pres', 'POST', `/events/${e.id}/content-plan`)).added, 0, 'never twice'); await no(403, 'mem', 'POST', `/events/${e.id}/content-plan`)
  assert.equal((await ok('mem', 'GET', '/content')).fill.find((f: Row) => f.id == e.id).link, 'http://test/e/' + e.slug)
  await ok('pres', 'POST', `/events/${e.id}/move`, { to: 'cancelled' }); assert.equal((await mine()).length, 0); await ok('pres', 'DELETE', '/events/' + e.id)
})
test('live: the screen shows the day, and only the crew can change it', async () => {
  const { e, t } = await liveEvent([['asha', 'ben']]), b = `/events/${e.id}/live`
  await no(403, 'vol', 'PATCH', b, { scene: 'clock' }); await ok('pres', 'PUT', `/events/${e.id}/crew`, [{ user_id: ids.vol, job: 'Desk' }])
  await no(400, 'vol', 'PATCH', b, { agenda: [{ title: 'Bad', place: '', starts_at: soon(2), ends_at: soon(1) }] })
  await ok('vol', 'PATCH', b, { agenda: [{ title: 'Lunch', place: 'Mess', starts_at: soon(2), ends_at: soon(3) }, { title: 'Build', place: '', starts_at: soon(-1), ends_at: soon(1) }, { title: 'Doors', place: '', starts_at: soon(-3), ends_at: soon(-2) }], wifi: { name: 'HWI', pass: 'secret-pass' } })
  const at = async () => (await ok(null, 'GET', '/public/live/' + e.slug)).agenda.map((s: Row) => [s.title, Math.round((+new Date(s.starts_at) - Date.now()) / 6e4), Math.round((+new Date(s.ends_at) - Date.now()) / 6e4)])
  assert.deepEqual(await at(), [['Doors', -180, -120], ['Build', -60, 60], ['Lunch', 120, 180]]); await ok('vol', 'POST', b + '/shift', { mins: 15 })
  assert.deepEqual(await at(), [['Doors', -180, -120], ['Build', -60, 75], ['Lunch', 135, 195]], 'what’s over stays, what’s on ends later, the rest moves')
  await ok('vol', 'POST', b + '/notice', { text: 'Food is here' }); const s = await call(null, 'GET', '/public/live/' + e.slug); assert.equal(s.d.notices[0].text, 'Food is here'); assert.equal(s.d.arrived, 2)
  assert.ok(!JSON.stringify(s.d).includes('secret-pass'), 'the Wi-Fi password is never public'); assert.equal((await ok(null, 'GET', `/public/ticket/${t[0]}/day`)).wifi.pass, 'secret-pass')
  await ok('vol', 'DELETE', `${b}/notice/${s.d.notices[0].id}`); assert.equal((await ok(null, 'GET', '/public/live/' + e.slug)).notices.length, 0)
  await no(409, 'vol', 'POST', b + '/demo', { do: 'start' }); await no(409, 'vol', 'POST', b + '/demo', { do: 'next' })
})
test('live settings: the crew shapes the screen and tickets, and what isn’t meant to be seen stays out', async () => {
  const { e, t } = await liveEvent([['abe', 'bea'], ['cy']]), b = `/events/${e.id}/live`, pub = () => ok(null, 'GET', '/public/live/' + e.slug), tick = () => ok(null, 'GET', `/public/ticket/${t[0]}/day`)
  let s = await pub(); assert.deepEqual([s.rotate.secs, s.look.theme, s.notice.takeover, s.help_topics.length], [12, 'dark', 45, 5], 'nothing set means the old behaviour')
  await no(400, 'pres', 'PATCH', b, { rotate: { scenes: ['clock'], secs: 2, clock: true } }); await no(400, 'pres', 'PATCH', b, { look: { accent: 'red' } }); await no(400, 'pres', 'PATCH', b, { help_topics: [] })
  await ok('pres', 'PATCH', b, { rotate: { scenes: ['slides', 'join'], secs: 30, clock: false }, look: { theme: 'light', accent: '#123456', size: 120 }, slides: [{ title: 'Be kind', body: '' }],
    agenda: [{ title: 'Crew briefing', place: '', starts_at: soon(1), ends_at: null, crew: true }, { title: 'Lunch', place: '', starts_at: soon(2), ends_at: null }], wifi: { name: 'HWI', pass: 'pw-123', who: 'all', screen: false, note: 'Floor 2' } })
  s = await pub(); assert.deepEqual([s.rotate.secs, s.look.theme, s.look.size, s.look.clock, s.slides[0].title], [30, 'light', 120, true, 'Be kind'])
  assert.deepEqual(s.agenda.map((x: Row) => x.title), ['Lunch'], 'crew-only parts stay off the screen'); assert.equal((await ok('pres', 'GET', b)).agenda.length, 2)
  assert.equal(s.shown_wifi, null); assert.ok(!JSON.stringify(s).includes('pw-123'))
  await ok('pres', 'PATCH', b, { wifi: { name: 'HWI', pass: 'pw-123', who: 'all', screen: true, note: '' } }); assert.equal((await pub()).shown_wifi.pass, 'pw-123', 'on the screen only once the crew asks')
  await db.all('update attendees set checked_in_at=null where code=$1', [t[1]]); const away = () => ok(null, 'GET', `/public/ticket/${t[1]}/day`)
  assert.equal((await away()).wifi.name, 'HWI', 'everyone with a ticket, when the crew says so'); await ok('pres', 'PATCH', b, { wifi: { name: 'HWI', pass: 'pw-123', who: 'here', screen: true, note: '' } }); assert.equal((await away()).wifi, null)
  // announcements: scheduled ones wait, taken-off ones go, and a pin is kept
  await ok('pres', 'POST', b + '/notice', { text: 'Later', at: soon(1) }); await ok('pres', 'POST', b + '/notice', { text: 'Now', pin: true, tickets: false }); await ok('pres', 'POST', b + '/notice', { text: 'Gone', at: soon(-2), until: soon(-1) })
  await no(400, 'pres', 'POST', b + '/notice', { text: 'Nowhere', screen: false, tickets: false }); await no(400, 'pres', 'POST', b + '/notice', { text: 'Backwards', at: soon(2), until: soon(1) })
  s = await pub(); assert.deepEqual(s.notices.map((n: Row) => [n.text, n.pin, n.tickets]), [['Now', true, false]]); assert.equal((await ok('pres', 'GET', b)).notices.length, 3, 'the crew sees every one')
  const later = (await ok('pres', 'GET', b)).notices.find((n: Row) => n.text == 'Later'); await ok('pres', 'PATCH', `${b}/notice/${later.id}`, { at: soon(-.01) }); assert.equal((await pub()).notices.length, 2, 'moved up, it shows')
  // running late, keeping what's on now
  await ok('pres', 'PATCH', b, { agenda: [{ title: 'Build', place: '', starts_at: soon(-1), ends_at: soon(1) }, { title: 'Demos', place: '', starts_at: soon(2), ends_at: null }] }); await ok('pres', 'POST', b + '/shift', { mins: 20, stretch: false })
  assert.deepEqual((await pub()).agenda.map((x: Row) => Math.round((+new Date(x.ends_at ?? x.starts_at) - Date.now()) / 6e4)), [60, 140])
  // help: the crew's own kinds, one of them urgent, and no need to say where
  await ok('pres', 'PATCH', b, { help_topics: [{ name: 'Lost', urgent: false }, { name: 'Hurt', urgent: true }], help_place: false })
  await no(400, null, 'POST', `/public/ticket/${t[0]}/help`, { topic: 'Tech help', body: '', place: '' }); await ok(null, 'POST', `/public/ticket/${t[0]}/help`, { topic: 'Hurt', body: '', place: '' })
  assert.equal((await db.one('select kind from desk where event_id=$1', [e.id]))!.kind, 'incident')
  // projects: what's asked, what must be answered, and a first version that's final
  await ok('pres', 'PATCH', b, { submits: true, submit_from: soon(1) }); assert.match(await no(409, null, 'PUT', `/public/ticket/${t[0]}/project`, P), /aren’t open/)
  await ok('pres', 'PATCH', b, { submit_from: null, submit_edit: false, fields: { repo: 'required', contact: 'off' } }); assert.match(await no(400, null, 'PUT', `/public/ticket/${t[0]}/project`, P), /Fill in/)
  await ok(null, 'PUT', `/public/ticket/${t[0]}/project`, { ...P, repo: 'https://github.com/x/y', contact: 'me@example.com' }); assert.equal((await tick()).project.contact, '', 'what wasn’t asked isn’t kept')
  assert.match(await no(409, null, 'PUT', `/public/ticket/${t[0]}/project`, { ...P, repo: 'https://github.com/x/z' }), /can’t change/)
  await ok(null, 'PUT', `/public/ticket/${t[1]}/project`, { ...P, title: 'Bell', repo: 'https://github.com/x/b' })
  // demos in the crew's own order, with pausing, more time and jumping
  const ids = (await ok('pres', 'GET', b)).teams.map((x: Row) => x.id); await no(409, 'pres', 'POST', b + '/demo', { do: 'start', how: 'given', order: [999] })
  await ok('pres', 'POST', b + '/demo', { do: 'start', how: 'given', order: [ids[1], ids[0]], secs: 60, hurry: 10, next: false }); s = await pub(); assert.deepEqual([s.demo.up[0].title, s.demo.hurry, s.demo.next, s.demo.of], ['Bell', 10, false, 2])
  await ok('pres', 'POST', b + '/demo', { do: 'pause' }); await ok('pres', 'POST', b + '/demo', { do: 'more', add: 60 }); s = await pub(); assert.ok(s.demo.paused > 115e3 && s.demo.paused <= 120e3, String(s.demo.paused))
  await ok('pres', 'POST', b + '/demo', { do: 'go', to: 1 }); s = await pub(); assert.deepEqual([s.demo.up[0].title, s.demo.paused, s.demo.at], ['Lamp', null, 2])
})
test('help: one open request a person, and they see who’s coming', async () => {
  const { e, t } = await liveEvent([['cara']]), h = `/public/ticket/${t[0]}/help`, ask = { topic: 'Tech help', body: 'Laptop won’t start', place: 'Table 4' }
  await ok(null, 'POST', h, ask); assert.match(await no(409, null, 'POST', h, ask), /already asked/)
  const d = (await ok('pres', 'GET', `/events/${e.id}/door`)).desk[0]; assert.equal(d.by_name, 'cara'); assert.equal(d.body, 'Tech help: Laptop won’t start')
  await ok('pres', 'POST', `/events/${e.id}/desk/${d.id}/take`); assert.equal((await ok(null, 'GET', `/public/ticket/${t[0]}/day`)).asks[0].helper, 'P')
  await ok(null, 'POST', `${h}/${d.id}/close`); await ok(null, 'POST', h, ask)
  const other = await liveEvent([['dev']]); await no(404, null, 'POST', `/public/ticket/${other.t[0]}/help/${d.id}/close`)
})
test('projects: handed in from a ticket, locked on time, public only with both yeses', async () => {
  const { e, t } = await liveEvent([['eli', 'fay'], ['gus']]), put = `/public/ticket/${t[0]}/project`, open = { submits: true, submit_by: soon(1) }
  assert.match(await no(409, null, 'PUT', put, P), /aren’t open/); await ok('pres', 'PATCH', `/events/${e.id}/live`, open)
  await no(400, null, 'PUT', put, { ...P, demo: 'javascript:alert(1)' }); await no(400, null, 'PUT', put, { ...P, drive: 'https://example.com/x' })
  await ok(null, 'PUT', put, P); await ok(null, 'PUT', put, { ...P, title: 'Lamp 2' }); await ok(null, 'PUT', `/public/ticket/${t[1]}/project`, { ...P, title: 'Private', publish: false })
  await ok('pres', 'PATCH', `/events/${e.id}/live`, { submit_by: soon(-.01) }); assert.match(await no(409, null, 'PUT', put, P), /Time’s up/)
  const all = async () => (await ok(null, 'GET', '/public/projects')).filter((p: Row) => p.slug == e.slug).map((p: Row) => p.title); assert.deepEqual(await all(), [])
  assert.equal((await ok('pres', 'POST', `/events/${e.id}/projects/show`)).shown, 1); assert.deepEqual(await all(), ['Lamp 2'])
  await ok('pres', 'PATCH', `/events/${e.id}/live`, { submit_by: soon(1) }); await ok(null, 'PUT', put, { ...P, title: 'Lamp 2' }); assert.deepEqual(await all(), ['Lamp 2'], 'saving without changes keeps the yes'); await ok(null, 'PUT', put, { ...P, title: 'Rude' }); assert.deepEqual(await all(), [], 'new words need a new yes')
  await ok(null, 'PUT', put, { ...P, title: 'Lamp 2' }); await ok('pres', 'POST', `/events/${e.id}/projects/show`); await ok('pres', 'PATCH', `/events/${e.id}/live`, { submit_by: soon(-.01) })
  const j = await ok('pres', 'GET', `/events/${e.id}/judging`), priv = j.projects.find((p: Row) => p.title == 'Private'); await no(409, 'pres', 'PATCH', `/events/${e.id}/projects/${priv.id}`, { shown: true }); await no(403, 'mem', 'GET', `/events/${e.id}/judging`)
  await ok('pres', 'POST', `/events/${e.id}/live/demo`, { do: 'start', secs: 60 }); let s = await ok(null, 'GET', '/public/live/' + e.slug); assert.equal(s.scene, 'demos'); assert.equal(s.demo.up.length, 2); assert.equal(s.demo.left, 1)
  await ok('pres', 'POST', `/events/${e.id}/live/demo`, { do: 'next' }); await ok('pres', 'POST', `/events/${e.id}/live/demo`, { do: 'next' }); s = await ok(null, 'GET', '/public/live/' + e.slug); assert.equal(s.demo, null); assert.equal(s.scene, 'auto')
})
test('judging: private links, weighted scores, and winners nobody sees early', async () => {
  const { e, t } = await liveEvent([['hal', 'ivy'], ['jon'], ['kim']]), b = `/events/${e.id}`
  assert.equal((await ok('pres', 'POST', b + '/projects/fill')).added, 3); assert.equal((await ok('pres', 'POST', b + '/projects/fill')).added, 0)
  await ok('pres', 'PATCH', b + '/judging', { criteria: [{ name: 'Works', weight: 3 }, { name: 'Idea', weight: 1 }] })
  for (const name of ['J1', 'J2']) await ok('pres', 'POST', b + '/judges', { name }); let g = await ok('pres', 'GET', b + '/judging')
  const [k1, k2] = g.judges.map((j: Row) => j.code), id = (x: string) => g.projects.find((p: Row) => p.title == 'Team ' + x).id, score = (k: string, x: string, scores: number[], skip = false) => call(null, 'PUT', `/public/judge/${k}/${id(x)}`, { scores, note: 'n', skip })
  assert.equal((await score(k1, 'hal', [10, 10])).s, 409, 'closed'); await ok('pres', 'PATCH', b + '/judging', { open: true })
  assert.equal((await score(k1, 'hal', [10])).s, 400); assert.equal((await score(k1, 'hal', [11, 1])).s, 400); assert.equal((await score('NOPE', 'hal', [5, 5])).s, 404)
  await score(k1, 'hal', [10, 2]); await score(k2, 'hal', [], true); await score(k1, 'jon', [2, 10]); await score(k2, 'jon', [4, 4]); await score(k1, 'kim', [5, 5]); g = await ok('pres', 'GET', b + '/judging')
  assert.deepEqual(g.projects.map((p: Row) => [p.title, p.score]), [['Team hal', 80], ['Team kim', 50], ['Team jon', 40]], 'weights count, and a skipped team isn’t a zero')
  assert.deepEqual((await ok(null, 'GET', '/public/judge/' + k2)).list.find((p: Row) => p.title == 'Team hal').skip, true)
  const other = await liveEvent([['lou']]); await ok('pres', 'POST', `/events/${other.e.id}/projects/fill`); const theirs = (await ok('pres', 'GET', `/events/${other.e.id}/judging`)).projects[0].id
  await no(404, null, 'PUT', `/public/judge/${k1}/${theirs}`, { scores: [5, 5], note: '', skip: false })
  await no(409, 'pres', 'PATCH', b + '/judging', { criteria: [{ name: 'New', weight: 1 }] })
  const list = [{ project_id: id('hal'), award: 'First prize' }, { project_id: id('kim'), award: 'Second prize' }]
  assert.equal((await ok('pres', 'POST', b + '/awards', { list, certificates: true })).issued, 3); assert.equal((await ok('pres', 'POST', b + '/awards', { list, certificates: true })).issued, 0, 'never twice')
  await ok('pres', 'PUT', b + '/crew', [{ user_id: ids.vol, job: '' }]); await no(403, 'vol', 'POST', b + '/reveal', { n: 2 })
  const seen = async () => (await ok(null, 'GET', '/public/live/' + e.slug)).winners.map((w: Row) => w.award)
  assert.deepEqual(await seen(), []); for (const p of ['/events/' + e.id, b + '/live']) assert.ok(!JSON.stringify((await ok('vol', 'GET', p))).includes('First prize'), 'crew can’t see the result early either')
  assert.equal((await ok(null, 'GET', '/public/ticket/' + t[0])).certificate, null, 'a winner’s own ticket doesn’t give it away')
  await db.all('update projects set publish=true,shown=true,title=$2 where id=$1', [id('hal'), 'Zebra']); const order = async () => (await ok(null, 'GET', '/public/projects')).filter((p: Row) => p.slug == e.slug).map((p: Row) => p.title), jon = id('jon')
  await db.all('update projects set publish=true,shown=true where id=$1', [jon]); assert.deepEqual(await order(), ['Team jon', 'Zebra'], 'nor does the order of the showcase')
  await ok('pres', 'POST', b + '/reveal', { n: 1 }); assert.deepEqual(await seen(), ['Second prize']); await ok('pres', 'POST', b + '/reveal', { n: 2 }); assert.deepEqual(await seen(), ['First prize', 'Second prize']); assert.deepEqual(await order(), ['Zebra', 'Team jon'])
  await ok('pres', 'POST', b + '/move', { to: 'done' }); const a = await ok(null, 'GET', `/public/events/${e.slug}/after`); assert.equal(a.came, 4); assert.equal(a.teams, 3); assert.equal(a.winners[0].team_name, 'Team hal')
  assert.ok((await ok(null, 'GET', '/public/past')).some((x: Row) => x.slug == e.slug && x.came == 4 && x.projects == 3))
  assert.ok((await ok(null, 'GET', '/public/ticket/' + t[0])).certificate)
  const notes = async () => (await ok('pres', 'GET', b + '/certificates')).list.filter((x: Row) => x.kind == 'winner').map((x: Row) => x.note).sort(), jons = (await db.all(`select 1 from attendees where event_id=$1 and entry_id=(select entry_id from projects where id=$2) and checked_in_at is not null`, [e.id, id('jon')])).length
  await ok('pres', 'POST', b + '/awards', { list: [{ project_id: id('kim'), award: 'First prize' }], certificates: false }); assert.deepEqual(await notes(), ['First prize'], 'a corrected result corrects the certificates')
  assert.equal((await ok('pres', 'POST', b + '/awards', { list: [...list, { project_id: id('jon'), award: 'Third prize' }], certificates: true })).issued, 2 + jons, 'a team that’s back gets its certificates back'); assert.deepEqual(await notes(), ['First prize', 'First prize', 'Second prize', ...Array(jons).fill('Third prize')])
  await ok('pres', 'DELETE', b); assert.equal((await call(null, 'GET', '/public/judge/' + k1)).s, 404, 'it all goes with the event')
})
test('finding a team: no email is ever shown, and a card needs its link opened first', async () => {
  const { e } = await liveEvent([]); await ok('pres', 'POST', `/events/${e.id}/move`, { to: 'open' }); const url = `/public/events/${e.slug}/seekers`, me = { kind: 'person', name: 'Mia', email: 'mia@example.com', skills: ['Design'], needs: ['Backend'], about: 'First hackathon' }
  const r = await ok(null, 'POST', url, me, posted); assert.deepEqual(r, { ok: false, code: null }, 'with email on, the link only goes to the address'); assert.deepEqual(await ok(null, 'GET', url), []); await no(409, null, 'POST', url, me)
  assert.deepEqual(await ok(null, 'POST', url, me, posted), r, 'a second try looks the same as a first'); assert.equal((await db.one(`select count(*)::int n from seekers where email='mia@example.com'`))!.n, 1)
  const k = (await db.one(`select code from seekers where email='mia@example.com'`))!.code; await ok(null, 'PATCH', '/public/seek/' + k, { ok: true }); const l = await ok(null, 'GET', url); assert.equal(l.length, 1); assert.ok(!JSON.stringify(l).includes('mia@'))
  await no(400, null, 'POST', `/public/seekers/${l[0].id}/hello`, { name: 'Z', email: 'z@example.com', message: 'see https://bad.example' }); for (const x of [{ name: 'Z', message: 'log in at evil.com/login' }, { name: 'Z\nBcc: a', message: 'hi' }]) await no(400, null, 'POST', `/public/seekers/${l[0].id}/hello`, { email: 'z@example.com', ...x })
  await ok(null, 'POST', `/public/seekers/${l[0].id}/hello`, { name: 'Zed', email: 'zed@example.com', message: 'Join us?' }); const m = await db.one(`select * from outbox where email='mia@example.com' order by id desc limit 1`); assert.match(m!.body, /Join us\?[^]*zed@example.com/); assert.ok(!m!.body.includes(k), 'the owner’s private link isn’t in a message they may reply to')
  await ok(null, 'PATCH', '/public/seek/' + k, { ok: false }); await no(404, null, 'POST', `/public/seekers/${l[0].id}/hello`, { name: 'Z', email: 'z@example.com', message: 'hi' })
  await ok(null, 'DELETE', '/public/seek/' + k); await no(404, null, 'GET', '/public/seek/' + k)
})
test('my HWI: the link goes to the email only, and shows only that person', async () => {
  const { e } = await liveEvent([['nia', 'oli']]), known = await ok(null, 'POST', '/public/my', { email: 'nia@example.com' }), un = await ok(null, 'POST', '/public/my', { email: 'nobody@example.com' }); assert.deepEqual(known, un, 'it never says whether an email is known')
  assert.equal((await db.one(`select count(*)::int n from outbox where email='nobody@example.com'`))!.n, 0); const link = (await db.one(`select body from outbox where email='nia@example.com' order by id desc limit 1`))!.body.match(/\/my\/(\S+)/)[1]
  const d = await ok(null, 'GET', '/public/my/' + link); assert.equal(d.went.length, 1); assert.equal(d.went[0].title, e.title); assert.equal(d.went[0].came, true); assert.equal(d.went[0].mates, 1); assert.ok(!JSON.stringify(d).includes('oli'))
  await no(404, null, 'GET', '/public/my/wrong'); await ok(null, 'POST', '/public/my', { email: 'nia@example.com' }); assert.equal((await db.one(`select count(*)::int n from passes where email='nia@example.com'`))!.n, 1, 'asking again right away sends nothing')
  const two = await ok('pres', 'POST', '/events', { title: 'Second', about: 'About it', summary: 's', starts_at: soon(48), place: 'H', capacity: 5, team: 'events', opens_at: soon(-1), closes_at: soon(24), checklist: false }); await db.all('insert into polls(event_id,yes,no,closed) values($1,2,1,true) on conflict(event_id) do update set closed=true', [two.id]); for (const to of ['proposed', 'approved', 'open']) await ok('pres', 'POST', `/events/${two.id}/move`, { to })
  const tk = (await ok(null, 'POST', `/public/events/${two.slug}/register`, { team_name: '', people: [{ name: 'nia', email: 'nia@example.com' }], answers: {}, idem: randomUUID() })).tickets[0].code; const hit = await ok('pres', 'POST', `/events/${two.id}/checkin`, { code: tk }); assert.equal(hit.nth, 2); assert.equal(hit.email, undefined)
})
test('voting on an idea: one each, nothing says who voted what, and no result until it ends', async () => {
  const e = await ok('mem', 'POST', '/events', { title: 'Idea', about: 'About it', team: 'design', checklist: false }), u = '/events/' + e.id, poll = (who = 'pres') => ok(who, 'GET', u + '/poll')
  assert.ok((await ok('lead', 'GET', '/today')).votes.some((x: Row) => x.id == e.id)); await no(403, 'vol', 'POST', u + '/vote', { yes: true }); await no(403, 'vol', 'GET', u + '/poll')
  await ok('lead', 'POST', u + '/vote', { yes: false }); await no(409, 'lead', 'POST', u + '/vote', { yes: true }); assert.ok(!(await ok('lead', 'GET', '/today')).votes.some((x: Row) => x.id == e.id))
  let r = await Promise.all([1, 2, 3].map(() => call('mem', 'POST', u + '/vote', { yes: true }))); assert.deepEqual(r.map(x => x.s).sort(), [200, 409, 409], 'three quick taps are one vote')
  await no(409, 'pres', 'POST', u + '/poll', { to: 'end' }); let p = await poll(); assert.equal(p.count, 2); assert.equal(p.voted, false); assert.ok(!('yes' in p) && !('no' in p), 'totals stay hidden, even from the president')
  await ok('pres', 'POST', u + '/vote', { yes: true }); await no(403, 'lead', 'POST', u + '/poll', { to: 'end' }); assert.ok(!('yes' in await poll()))
  assert.ok(!JSON.stringify(await db.all('select action from history')).toLowerCase().includes('voted')); assert.deepEqual(Object.keys((await db.one('select * from voted limit 1'))!).sort(), ['event_id', 'user_id'])
  await ok('pres', 'POST', u + '/poll', { to: 'end' }); p = await poll('mem'); assert.deepEqual([p.open, p.yes, p.no, p.count], [false, 2, 1, 3]); assert.equal((await db.all('select 1 from voted where event_id=$1', [e.id])).length, 0)
  await no(409, 'lead', 'POST', u + '/vote', { yes: true }); await ok('pres', 'POST', u + '/poll', { to: 'again' }); p = await poll(); assert.deepEqual([p.open, p.count], [true, 0])
  // sending it for approval ends the vote, and one or two votes never show
  await ok('mem', 'POST', u + '/vote', { yes: true }); const listed = async (who: string) => (await ok(who, 'GET', '/events')).find((x: Row) => x.id == e.id)
  assert.equal((await listed('mem')).to_vote, false, 'already voted'); assert.equal((await listed('lead')).to_vote, true); await no(409, 'pres', 'POST', u + '/move', { to: 'proposed' })
  await ok('lead', 'POST', u + '/vote', { yes: true }); await ok('pres', 'POST', u + '/vote', { yes: false }); await no(409, 'pres', 'POST', u + '/move', { to: 'proposed' }); assert.equal((await ok('pres', 'GET', u)).vote_ended, false)
  await ok('mem', 'PATCH', u, { place: 'Lab', capacity: 9 }); await ok('pres', 'POST', u + '/poll', { to: 'end' }); assert.equal((await listed('lead')).to_vote, false); assert.equal((await ok('pres', 'GET', u)).vote_ended, true)
  await ok('pres', 'POST', u + '/move', { to: 'proposed' }); p = await poll(); assert.deepEqual([p.open, p.yes, p.no], [false, 2, 1], 'the result goes along with it'); await no(409, 'lead', 'POST', u + '/vote', { yes: true })
  await ok('pres', 'DELETE', u); assert.equal((await db.all('select 1 from polls where event_id=$1', [e.id])).length, 0)
})
test('counters: one each across two phones, the last one goes once, and only for people who are here', async () => {
  const { e, t } = await liveEvent([['ann', 'bob'], ['cat']], { questions: [{ label: 'Food', type: 'choice', options: ['Veg', 'Non-veg'], required: false, per: 'person' }] }), b = '/events/' + e.id, C = b + '/counters'
  const other = await liveEvent([['dan']]), codes = async (id: number) => (await db.all('select code from attendees where event_id=$1 order by id', [id])).map(x => x.code as string), [ann, bob, cat] = await codes(e.id)
  await db.all(`update attendees set answers='{"Food":"Veg"}' where code=$1`, [ann])
  const meal = { name: 'Dinner', kind: 'meal', each: 1, stock: null, ask: 'Food' }; await no(403, 'mem', 'POST', C, meal); await no(400, 'pres', 'POST', C, { ...meal, ask: 'Shoe size' })
  const i = await ok('pres', 'POST', C, meal), G = `${C}/${i.id}/give`; await no(409, 'pres', 'POST', C, { ...meal, name: 'dinner' }); await no(403, 'vol', 'POST', G, { code: ann }); await ok('pres', 'PUT', b + '/crew', [{ user_id: ids.vol, job: 'Food' }])
  const both = await Promise.all([1, 2, 3, 4].map(n => call(n % 2 ? 'vol' : 'pres', 'POST', G, { code: 'http://test/t/' + ann }))); assert.equal(both.filter(x => x.d.ok).length, 1); assert.equal(both.find(x => x.d.ok)!.d.answer, 'Veg'); assert.equal(both.find(x => !x.d.ok)!.d.why, 'Already had theirs')
  assert.equal((await ok('vol', 'POST', G, { code: (await codes(other.e.id))[0] })).why, 'This ticket is for a different event.'); assert.equal((await ok('vol', 'POST', G, { code: 'NOPE' })).ok, false)
  await no(403, 'vol', 'POST', G, { code: ann, extra: true }); assert.equal((await ok('pres', 'POST', G, { code: ann, extra: true })).had, 2)
  await no(403, 'vol', 'POST', `${C}/${i.id}/undo`, { code: ann }); await ok('pres', 'POST', `${C}/${i.id}/undo`, { code: ann })
  const g = await ok('vol', 'GET', `${C}?item=${i.id}&q=ann`); assert.equal(g.list[0].given, 1); assert.equal(g.arrived, 3); assert.deepEqual(g.split, [{ answer: '', people: 2, had: 0 }, { answer: 'Veg', people: 1, had: 1 }]); assert.equal(g.found[0].had, 1); assert.ok(!JSON.stringify(g).includes('@example.com'), 'no emails at the counter')
  await ok('vol', 'POST', G, { code: bob }); await ok('vol', 'POST', `${C}/${i.id}/undo`, { code: bob }); assert.equal((await ok('vol', 'POST', G, { code: bob })).ok, true, 'a wrong scan can be taken back and done again')
  // the last T-shirt
  const s = await ok('pres', 'POST', C, { name: 'T-shirt', kind: 'swag', each: 1, stock: 1, ask: '' }), T = `${C}/${s.id}/give`, race = await Promise.all([bob, cat].map(code => call('vol', 'POST', T, { code }))); assert.deepEqual(race.map(x => x.d.ok).sort(), [false, true]); assert.equal(race.find(x => !x.d.ok)!.d.why, 'None left')
  await no(404, 'pres', 'POST', `/events/${other.e.id}/counters/${s.id}/give`, { code: bob }); await no(404, 'pres', 'DELETE', `/events/${other.e.id}/counters/${s.id}`)
  await ok('pres', 'PATCH', `${C}/${i.id}`, { closed: true }); assert.match((await ok('vol', 'POST', G, { code: cat })).why, /closed/); await ok('pres', 'PATCH', `${C}/${i.id}`, { closed: false, each: 2 }); assert.equal((await ok('vol', 'POST', G, { code: ann })).had, 2, 'second helpings')
  await db.all('update attendees set checked_in_at=null where code=$1', [cat]); assert.match((await ok('vol', 'POST', G, { code: cat })).why, /Not checked in/)
  assert.deepEqual((await ok(null, 'GET', `/public/ticket/${t[0]}/day`)).items.map((x: Row) => [x.name, x.had, x.each]), [['Dinner', 2, 2], ['T-shirt', 0, 1]])
  assert.deepEqual((await ok('pres', 'GET', b + '/report')).items.map((x: Row) => [x.name, x.given, x.people]), [['Dinner', 3, 2], ['T-shirt', 1, 1]])
  const n = await ok('pres', 'POST', b + '/copy'); assert.deepEqual((await ok('pres', 'GET', `/events/${n.id}/counters`)).list.map((x: Row) => [x.name, x.given]), [['Dinner', 0], ['T-shirt', 0]])
  await ok('pres', 'POST', b + '/move', { to: 'done' }); await no(409, 'vol', 'POST', G, { code: bob }); await ok('pres', 'DELETE', b); assert.equal((await db.all('select 1 from items where event_id=$1', [e.id])).length, 0)
})

test('screens that refresh all day ask the database for little, and stay right', async () => {
  const { e, t } = await liveEvent([['ann', 'bob'], ['cat']]), b = '/events/' + e.id
  const count = async (who: string | null, path: string) => { let n = 0; const { one, all } = db; db.one = ((...a: [string]) => (n++, one(...a))) as typeof one; db.all = ((...a: [string]) => (n++, all(...a))) as typeof all; try { const r = await call(who, 'GET', path); assert.equal(r.s, 200, JSON.stringify(r.d)); return { n, d: r.d } } finally { db.one = one; db.all = all } }
  const code = t[0]
  assert.equal((await count(null, `/public/ticket/${code}/day`)).n, 1); assert.equal((await count(null, '/public/live/' + e.slug)).n, 1)
  for (const p of ['/door?q=', '/counters?item=&q=', '/live']) assert.ok((await count('pres', b + p)).n <= 3, p)
  // nothing is remembered between two looks, so a change shows the next time anyone asks
  const before = (await count('pres', b + '/door?q=')).d.desk.length; assert.equal((await call('pres', 'POST', b + '/desk', { kind: 'help', body: 'Cable', place: 'Row 2' })).s, 200)
  const now = (await count('pres', b + '/door?q=')).d.desk; assert.equal(now.length, before + 1); assert.match(now[0].created_at, /^\d{4}-\d\d-\d\dT[\d:.]+Z$/)
  assert.equal((await call(null, 'GET', '/public/ticket/NOPE/day')).s, 404)
})
test('the light counter for refreshing screens still stops a flood', () => {
  const k = 'x' + Math.random(), t = Date.now(); for (let i = 0; i < 3; i++) assert.equal(hurried(k, 3, t), false)
  assert.equal(hurried(k, 3, t), true); assert.equal(hurried(k + 'other', 3, t), false); assert.equal(hurried(k, 3, t + 61e3), false)
})

test('an idea’s way to becoming an event: vote, decision, approval, and only then into Work', async () => {
  const e = await ok('mem', 'POST', '/events', { title: 'Robot night', about: '', team: 'design', capacity: 0 }), u = '/events/' + e.id
  const board = async (who = 'pres') => (await ok(who, 'GET', '/tasks')).filter((t: Row) => t.event_id == e.id).map((t: Row) => t.title), here = async () => ok('pres', 'GET', '/tasks?event=' + e.id), today = async (who: string) => ok(who, 'GET', '/today')
  const own = await ok('pres', 'POST', '/tasks', { title: 'Borrow a projector', event_id: e.id, assignee: (await ok('pres', 'GET', '/me')).me.id, team: 'design', due: '2099-01-10' })
  const cal = async () => (await ok('pres', 'GET', '/calendar?from=2099-01-01T00:00:00.000Z&to=2099-01-31T00:00:00.000Z')).some((x: Row) => x.kind == 'task' && x.id == own.id), inDay = async (who: string, id: number) => (await today(who)).tasks.some((t: Row) => t.id == id)
  // nothing reaches Work, Today or the calendar while it's an idea, but the event's own page has it
  assert.deepEqual(await board(), []); assert.equal(await inDay('pres', own.id), false); assert.equal(await cal(), false); assert.deepEqual((await here()).map((t: Row) => t.title), ['Borrow a projector'])
  // nobody gets round the vote, not even with the manual controls
  for (const to of ['proposed', 'approved', 'open', 'live']) await no(409, 'pres', 'POST', u + '/move', { to })
  assert.deepEqual((await ok('pres', 'GET', u)).any, ['cancelled'])
  // dropped and brought back is still not a vote
  await ok('mem', 'POST', u + '/vote', { yes: true }); await ok('pres', 'POST', u + '/move', { to: 'cancelled' }); await no(409, 'pres', 'POST', u + '/move', { to: 'approved' }); await ok('pres', 'POST', u + '/move', { to: 'draft' })
  assert.deepEqual([(await ok('pres', 'GET', u + '/poll')).open, (await ok('pres', 'GET', u)).vote_ended], [true, false])
  for (const who of ['mem', 'lead', 'pres']) await ok(who, 'POST', u + '/vote', { yes: true })
  // only the board ends the vote and sends it on, even though the member is in charge of it
  await no(403, 'mem', 'POST', u + '/poll', { to: 'end' }); await no(403, 'lead', 'POST', u + '/poll', { to: 'end' }); await ok('pres', 'POST', u + '/poll', { to: 'end' })
  assert.ok((await today('pres')).waiting.some((w: Row) => w.kind == 'decide' && w.id == e.id)); assert.ok(!(await today('lead')).waiting.some((w: Row) => w.kind == 'decide'))
  await no(403, 'mem', 'POST', u + '/move', { to: 'proposed' })
  // it says what's missing first
  assert.deepEqual((await ok('pres', 'GET', u)).needs, ['A place', 'Number of seats', 'About the event']); await no(409, 'pres', 'POST', u + '/move', { to: 'proposed' })
  await ok('mem', 'PATCH', u, { about: 'Teams build a robot.', place: 'Lab', capacity: 30 }); await ok('pres', 'POST', u + '/move', { to: 'proposed' })
  // what approval needs is there now, apart from the rest: on the event and on their Today, not in Work
  const ask = (await here()).filter((t: Row) => t.approval); assert.deepEqual(ask.map((t: Row) => t.title).sort(), ['Get permission from the college', 'Write the event proposal']); assert.equal((await here()).length, 3)
  assert.deepEqual(await board(), []); assert.equal(await inDay('mem', ask[0].id), true); assert.equal(await inDay('pres', own.id), false); assert.equal((await ok('pres', 'GET', u)).left, 2)
  await no(403, 'lead', 'POST', u + '/move', { to: 'approved' }); await ok('mem', 'PATCH', '/tasks/' + ask[0].id, { status: 'done' })
  // approved: everything lands in Work at once, and only once
  await ok('pres', 'POST', u + '/move', { to: 'approved' }); const all = await board(); assert.ok(all.includes('Borrow a projector') && all.includes('Book the venue')); assert.equal(new Set(all).size, all.length); assert.equal(await inDay('pres', own.id), true); assert.equal(await cal(), true)
  await ok('pres', 'DELETE', '/tasks/' + (await here()).find((t: Row) => t.title == 'Announce it').id)
  await ok('pres', 'POST', u + '/move', { to: 'draft' }); assert.deepEqual(await board(), []); await ok('pres', 'POST', u + '/move', { to: 'proposed' }); await ok('pres', 'POST', u + '/move', { to: 'approved' }); assert.equal((await board()).length, all.length - 1, 'what was deleted stays deleted')
  // called off: its tasks leave Work, and deleting it doesn't bring them back
  await ok('pres', 'POST', u + '/move', { to: 'cancelled' }); assert.deepEqual(await board(), []); const kept = (await here()).map((t: Row) => t.id); await ok('pres', 'DELETE', u); assert.deepEqual((await db.all('select status from tasks where id=any($1::int[])', [`{${kept}}`])).map(t => t.status), ['done'])
})
test('picking from the checklist early settles what joins later', async () => {
  const e = await ok('pres', 'POST', '/events', { title: 'Picked', about: 'a', place: 'b', capacity: 5, team: 'design' }), u = '/events/' + e.id
  await ok('pres', 'POST', u + '/checklist', { titles: ['Book the venue'] }); await db.all('insert into polls values($1,2,1,true)', [e.id]); for (const to of ['proposed', 'approved']) await ok('pres', 'POST', u + '/move', { to })
  assert.deepEqual((await ok('pres', 'GET', '/tasks')).filter((t: Row) => t.event_id == e.id).map((t: Row) => t.title), ['Book the venue']); await ok('pres', 'DELETE', u)
})
test('updating a club that’s already running: approved events don’t get the checklist again, and its own list keeps its changes', async () => {
  const sql = readFileSync(new URL('./schema.sql', import.meta.url), 'utf8').split('-- once: events that already went ahead')[1].split('\n').slice(1).join('\n'), old = (await db.one(`select value from settings where key='checklist'`))!.value
  await db.all(`update settings set value=$1 where key='checklist'`, [JSON.stringify([{ title: 'Get permission from the college', team: 'events', before: 9, notes: 'ours', steps: [] }, { title: 'Our own task', team: null, before: null, notes: '', steps: [] }])]); await db.all(`delete from settings where key='approval_tasks'`)
  const a = (await db.one(`insert into events(slug,title,status) values('old-a','A','approved') returning id`))!.id, b = (await db.one(`insert into events(slug,title,status) values('old-b','B','proposed') returning id`))!.id
  const d = (await db.one(`insert into events(slug,title,status) values('old-d','D','draft') returning id`))!.id; await db.all(`insert into tasks(title,event_id,before) values('Get permission from the college',$1,25),('Book the venue',$1,21)`, [d])
  await db.all(sql); assert.equal((await db.one('select checklist from events where id=$1', [d]))!.checklist, false, 'a draft that has its tasks keeps exactly those'); assert.deepEqual((await db.all('select approval from tasks where event_id=$1 order by id', [d])).map(t => t.approval), [true, false]); await db.all('delete from tasks where event_id=$1', [d]); await db.all('delete from events where id=$1', [d])
  const l = (await db.one(`select value from settings where key='checklist'`))!.value
  assert.deepEqual(l.map((i: Row) => [i.title, i.before, i.notes, !!i.approval]), [['Get permission from the college', 9, 'ours', true], ['Our own task', null, '', false]]); assert.deepEqual((await db.all('select checklist from events where id=any($1::int[]) order by id', [`{${a},${b}}`])).map(x => x.checklist), [false, true])
  await db.all(`update events set checklist=true where id=$1`, [a]); await db.all(sql); assert.equal((await db.one('select checklist from events where id=$1', [a]))!.checklist, true, 'it only happens once')
  await db.all('delete from events where id=any($1::int[])', [`{${a},${b}}`]); await db.all(`update settings set value=$1 where key='checklist'`, [JSON.stringify(old)])
})
