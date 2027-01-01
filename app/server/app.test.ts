import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { existsSync, readFileSync } from 'node:fs'
import { createApp, CSP, shell } from './app.ts'
import { type Db } from './db.ts'
import { remind } from './mail.ts'
import { openLocal } from './db-local.ts'
import { connect, db as perRequest, withDb } from './db-pg.ts'
import { network } from './auth.ts'

// With TEST_DATABASE_URL set, this runs on a real Postgres with one connection per request, like production.
const REAL = process.env.TEST_DATABASE_URL, PW = 'a'.repeat(43)

let db: Db, app: ReturnType<typeof createApp>
const jar: Record<string, string> = {}, ids: Record<string, number> = {}
async function call(who: string | null, method: string, path: string, body?: unknown, head: Record<string, string> = {}) {
  const send = async () => app.request('/api' + path, { method, headers: { 'x-hwi': '1', 'content-type': 'application/json', ...(who ? { cookie: jar[who] } : {}), ...head }, body: body === undefined ? undefined : JSON.stringify(body) })
  const r = REAL ? await withDb(REAL, send, () => {}) : await send()
  const c = r.headers.get('set-cookie'), text = await r.text()
  let data: any; try { data = JSON.parse(text) } catch { data = text }
  return { s: r.status, d: data, cookie: c?.split(';')[0], raw: c }
}
async function join(key: string, role: string, team: string | null) {
  const r = await call('pres', 'POST', '/people', { name: key, email: `${key}@example.com`, role, team, title: '' }); assert.equal(r.s, 200, JSON.stringify(r.d))
  const a = await call(null, 'POST', '/public/invite/' + r.d.link.split('/').pop(), { password: PW }); assert.equal(a.s, 200)
  jar[key] = a.cookie!; ids[key] = (await call(key, 'GET', '/me')).d.me.id
}
const soon = (h: number) => new Date(Date.now() + h * 36e5).toISOString()
let n = 0
async function openEvent(capacity: number, x: object = {}) {
  const e = (await call('pres', 'POST', '/events', { title: 'Event ' + ++n, about: 'About it', summary: 's', starts_at: soon(48), place: 'Hall', capacity, team: 'events', opens_at: soon(-1), closes_at: soon(24), ...x })).d
  await db.all('insert into polls(event_id,yes,no,closed) values($1,2,1,true) on conflict(event_id) do update set closed=true', [e.id]); for (const to of ['proposed', 'approved', 'open']) assert.equal((await call('pres', 'POST', `/events/${e.id}/move`, { to })).s, 200)
  return e
}
const reg = (slug: string, emails: string[], team_name = '', idem = randomUUID(), answers = {}) => call(null, 'POST', `/public/events/${slug}/register`, { team_name, people: emails.map(e => ({ name: e, email: e + '@example.com' })), answers, idem })

before(async () => {
  db = REAL ? connect(REAL) : await openLocal(); app = createApp(REAL ? perRequest : db, { site: 'http://test', setupKey: 'KEY', ip: () => 'test' })
  assert.equal((await createApp(db, { site: '', setupKey: '', ip: () => 'x' }).request('/api/public/setup', { method: 'POST', headers: { 'x-hwi': '1' }, body: JSON.stringify({ key: '', name: 'P', email: 'p@example.com', password: PW }) })).status, 403, 'an unset setup key never works')
  assert.equal((await call(null, 'POST', '/public/setup', { key: 'bad', name: 'P', email: 'pres@example.com', password: PW })).s, 403)
  const r = await call(null, 'POST', '/public/setup', { key: 'KEY', name: 'P', email: 'pres@example.com', password: PW }); assert.equal(r.s, 200); jar.pres = r.cookie!
  assert.match(r.raw!, /HttpOnly/); assert.match(r.raw!, /SameSite=Lax/)
  ids.pres = (await call('pres', 'GET', '/me')).d.me.id
  await join('exec', 'executive', null); await join('design', 'lead', 'design'); await join('tech', 'lead', 'tech'); await join('mem', 'member', 'design'); await join('vol', 'volunteer', 'events')
})
after(() => db.close())

test('nobody gets in without signing in, and forged requests are refused', async () => {
  for (const p of ['/me', '/tasks', '/people', '/applicants', '/money', '/outbox']) assert.equal((await call(null, 'GET', p)).s, 401)
  assert.equal((await call('pres', 'POST', '/posts', { title: 'x', body: '', team: null, pinned: false }, { 'x-hwi': '' })).s, 403)
  assert.equal((await call(null, 'POST', '/public/setup', { key: 'KEY', name: 'X', email: 'x@example.com', password: PW })).s, 409)
  assert.equal((await call(null, 'POST', '/public/demo', { id: 1 })).s, 404)
  assert.equal((await call(null, 'POST', '/public/login', { email: 'pres@example.com', password: 'b'.repeat(43) })).s, 401)
  assert.equal((await call(null, 'POST', '/public/login', { email: 'pres@example.com', password: PW })).s, 200)
})
test('repeated password guesses are slowed down', async () => {
  let s = 0; for (let i = 0; i < 10; i++) s = (await call(null, 'POST', '/public/login', { email: 'guess@example.com', password: 'c'.repeat(43) })).s
  assert.equal(s, 429)
})
test('150 people race for 40 seats: exactly 40 get one', async () => {
  const e = await openEvent(40), r = await Promise.all(Array.from({ length: 150 }, (_, i) => reg(e.slug, ['race' + i])))
  assert.equal(r.filter(x => x.d.status == 'confirmed').length, 40); assert.equal(r.filter(x => x.d.status == 'waitlisted').length, 110)
  assert.equal((await db.one(`select coalesce(sum(size),0)::int n from entries where event_id=$1 and status='confirmed'`, [e.id]))!.n, 40)
})
test('a repeated click returns the same ticket, and one email gets one seat', async () => {
  const e = await openEvent(10), k = randomUUID(), [a, b] = await Promise.all([reg(e.slug, ['twice'], '', k), reg(e.slug, ['twice'], '', k)])
  assert.deepEqual(a.d, b.d); assert.equal((await reg(e.slug, ['TWICE'])).s, 409)
  const many = await Promise.all(Array.from({ length: 8 }, () => reg(e.slug, ['same']))); assert.equal(many.filter(x => x.s == 200).length, 1)
})
test('the waiting list moves in order and teams stay together', async () => {
  const e = await openEvent(4, { team_min: 1, team_max: 4 })
  const a = await reg(e.slug, ['a1', 'a2'], 'A'), b = await reg(e.slug, ['b1', 'b2', 'b3'], 'B'), c = await reg(e.slug, ['c1'], 'C')
  assert.deepEqual([a.d.status, b.d.status, c.d.status], ['confirmed', 'waitlisted', 'waitlisted'])
  const st = async (r: any) => (await call(null, 'GET', '/public/ticket/' + r.d.tickets[0].code)).d.status
  assert.equal((await call(null, 'POST', `/public/ticket/${a.d.tickets[1].code}/cancel`)).s, 200)
  assert.equal(await st(b), 'confirmed'); assert.equal(await st(c), 'waitlisted')
  assert.equal((await call('pres', 'PATCH', `/events/${e.id}`, { capacity: 3 })).s, 409)
  assert.equal((await call('pres', 'PATCH', `/events/${e.id}`, { capacity: 5 })).s, 200); assert.equal(await st(c), 'confirmed')
})
test('registration rules are checked on the server', async () => {
  const early = await openEvent(5, { opens_at: soon(1) }), late = await openEvent(5, { opens_at: soon(-3), closes_at: soon(-1) })
  assert.equal((await reg(early.slug, ['z'])).s, 409); assert.equal((await reg(late.slug, ['z'])).s, 409)
  const q = await openEvent(5, { questions: [{ label: 'Food', type: 'choice', options: ['Veg'], required: true }] })
  assert.equal((await reg(q.slug, ['z'])).s, 400); assert.equal((await reg(q.slug, ['z'], '', randomUUID(), { Food: 'Cake' })).s, 400); assert.equal((await reg(q.slug, ['z'], '', randomUUID(), { Food: 'Veg' })).s, 200)
  assert.equal((await reg(q.slug, ['y1', 'y2'])).s, 400)
  const draft = (await call('pres', 'POST', '/events', { title: 'Secret', about: 'About it', team: 'events' })).d; assert.equal((await call(null, 'GET', '/public/events/' + draft.slug)).s, 404)
})
test('a ticket works once, at the right event, for assigned crew only', async () => {
  const e = await openEvent(1), f = await openEvent(3), r = await reg(e.slug, ['door']), w = await reg(e.slug, ['waits']), k = r.d.tickets[0].code
  assert.equal((await call('vol', 'POST', `/events/${e.id}/checkin`, { code: k })).s, 403); assert.equal((await call('vol', 'GET', `/events/${e.id}`)).s, 403)
  assert.equal((await call('pres', 'PUT', `/events/${e.id}/crew`, [{ user_id: ids.vol, job: 'Door' }])).s, 200)
  const both = await Promise.all([1, 2, 3].map(() => call('vol', 'POST', `/events/${e.id}/checkin`, { code: 'http://test/t/' + k }))); assert.equal(both.filter(x => x.d.ok).length, 1)
  assert.equal((await call('vol', 'POST', `/events/${e.id}/checkin`, { code: w.d.tickets[0].code })).d.ok, false); assert.equal((await call('pres', 'POST', `/events/${f.id}/checkin`, { code: k })).d.ok, false)
  assert.equal((await call('vol', 'GET', `/events/${e.id}/entries`)).s, 403); assert.equal((await call('vol', 'GET', `/events/${e.id}/export.csv`)).s, 403)
  assert.ok(!JSON.stringify((await call('vol', 'GET', `/events/${e.id}/door?q=door`)).d).includes('@example.com'), 'the desk never sees emails')
  assert.equal((await call(null, 'POST', `/public/ticket/${w.d.tickets[0].code}/feedback`, { rating: 5, good: '', better: '' })).s, 409); assert.equal((await call(null, 'POST', `/public/ticket/${k}/cancel`)).s, 409)
  assert.equal((await call('exec', 'POST', `/events/${e.id}/certificates`)).s, 409)
  for (const to of ['live', 'done']) assert.equal((await call('pres', 'POST', `/events/${e.id}/move`, { to })).s, 200)
  assert.equal((await call('exec', 'POST', `/events/${e.id}/certificates`)).d.issued, 1); assert.equal((await call('exec', 'POST', `/events/${e.id}/certificates`)).d.issued, 0)
  const x = (await call('pres', 'GET', `/events/${e.id}/report`)).d.certificates[0]; assert.equal((await call(null, 'GET', '/public/verify/' + x.code)).d.name, 'door')
})
test('the exported list can’t run formulas', async () => {
  const e = await openEvent(3); await call(null, 'POST', `/public/events/${e.slug}/register`, { team_name: '', people: [{ name: '=1+1', email: 'f@example.com' }], answers: {}, idem: randomUUID() })
  assert.ok((await call('pres', 'GET', `/events/${e.id}/export.csv`)).d.includes(`"'=1+1"`))
})
test('leads stay inside their own team; members can’t approve', async () => {
  const e = (await call('design', 'POST', '/events', { title: 'Design day', about: 'About it', team: 'design' })).d
  assert.equal((await call('tech', 'PATCH', `/events/${e.id}`, { title: 'Mine' })).s, 403); assert.equal((await call('design', 'POST', `/events/${e.id}/move`, { to: 'proposed' })).s, 403, 'only the board sends it on'); assert.equal((await call('pres', 'POST', `/events/${e.id}/move`, { to: 'proposed' })).s, 409, 'the crew votes first'); await db.all('insert into polls(event_id,yes,no,closed) values($1,2,1,true) on conflict(event_id) do update set closed=true', [e.id]); assert.equal((await call('design', 'PATCH', `/events/${e.id}`, { place: 'Hall', capacity: 5 })).s, 200); assert.equal((await call('design', 'POST', `/events/${e.id}/move`, { to: 'proposed' })).s, 403); assert.equal((await call('pres', 'POST', `/events/${e.id}/move`, { to: 'proposed' })).s, 200); assert.equal((await call('design', 'POST', `/events/${e.id}/move`, { to: 'approved' })).s, 403)
  assert.equal((await call('design', 'POST', '/posts', { title: 'x', body: '', team: null, pinned: false })).s, 403); assert.equal((await call('mem', 'POST', '/posts', { title: 'x', body: '', team: 'design', pinned: false })).s, 403)
  const t = (await call('design', 'POST', '/tasks', { title: 'Poster', team: 'design', assignee: ids.mem })).d; assert.equal((await call('tech', 'PATCH', `/tasks/${t.id}`, { status: 'done' })).s, 403)
  assert.equal((await call('mem', 'PATCH', `/tasks/${t.id}`, { status: 'review' })).s, 200); assert.equal((await call('mem', 'PATCH', `/tasks/${t.id}`, { assignee: ids.pres })).s, 403); assert.equal((await call('vol', 'GET', `/tasks/${t.id}`)).s, 403)
})
test('nobody can climb above their own role or lock the club out', async () => {
  assert.equal((await call('exec', 'POST', '/people', { name: 'x', email: 'x@example.com', role: 'president', team: null, title: '' })).s, 403)
  assert.equal((await call('exec', 'PATCH', `/people/${ids.exec}`, { role: 'vice' })).s, 403); assert.equal((await call('exec', 'POST', `/people/${ids.pres}/link`)).s, 403)
  assert.equal((await call('mem', 'PATCH', `/people/${ids.mem}`, { role: 'lead' })).s, 403); assert.equal((await call('exec', 'PATCH', '/roles/member', { caps: ['delete'] })).s, 403, 'you can’t give out what you don’t have'); assert.equal((await call('design', 'PATCH', '/roles/member', { caps: [] })).s, 403)
  assert.equal((await call('pres', 'PATCH', `/people/${ids.pres}`, { active: false })).s, 409); assert.equal((await call('pres', 'PATCH', '/roles/president', { caps: [] })).s, 409)
  assert.ok(!('email' in (await call('mem', 'GET', '/people')).d.find((p: any) => p.id == ids.pres)))
})
test('money needs a second person', async () => {
  const m = (await call('pres', 'POST', '/money', { kind: 'budget', title: 'Food', amount: 500, note: '', receipt: '', team: null, event_id: null })).d
  const x = (await call('exec', 'POST', '/money', { kind: 'budget', title: 'Mine', amount: 5, note: '', receipt: '', team: null, event_id: null })).d
  assert.equal((await call('exec', 'POST', `/money/${x.id}/decide`, { to: 'approved', decision: '' })).s, 403); assert.equal((await call('exec', 'DELETE', `/money/${x.id}`)).s, 200); assert.equal((await call('design', 'POST', `/money/${m.id}/decide`, { to: 'approved', decision: '' })).s, 403)
  assert.equal((await call('exec', 'POST', `/money/${m.id}/decide`, { to: 'paid', decision: '' })).s, 200, 'executives can skip a step on someone else’s request'); assert.equal((await call('exec', 'POST', `/money/${m.id}/decide`, { to: 'approved', decision: '' })).s, 200)
  assert.ok(!(await call('mem', 'GET', '/money')).d.some((x: any) => x.id == m.id))
  assert.equal((await call('mem', 'POST', '/money', { kind: 'expense', title: 'x', amount: 5, note: '', receipt: 'javascript:alert(1)', team: 'design', event_id: null })).s, 400)
})
test('recruiting: closed by default, private to the right team, ends in an invitation', async () => {
  const a = { name: 'App', email: 'app@example.com', year: '1', course: 'c', first_team: 'design', second_team: null, answers: { 'Why do you want to join?': 'why' }, consent: true }
  assert.equal((await call(null, 'POST', '/public/apply', a)).s, 409); assert.equal((await call('design', 'PATCH', '/settings', { recruiting: true })).s, 403); assert.equal((await call('pres', 'PATCH', '/settings', { recruiting: true })).s, 200)
  assert.equal((await call(null, 'POST', '/public/apply', { ...a, consent: false })).s, 400); assert.equal((await call(null, 'POST', '/public/apply', a)).s, 200); assert.equal((await call(null, 'POST', '/public/apply', a)).s, 200, 'the answer never says who applied before')
  assert.equal((await db.one(`select count(*)::int n from applicants where email='app@example.com'`))!.n, 1); assert.equal((await db.one(`select count(*)::int n from outbox where email='app@example.com' and subject like 'We already%'`))!.n, 1)
  assert.equal((await call(null, 'POST', '/public/apply', { ...a, answers: {} })).s, 400); assert.equal((await call(null, 'POST', '/public/apply', { ...a, email: 'other@example.com', answers: {} })).s, 400, 'a missing answer looks the same for everyone')
  const id = (await call('design', 'GET', '/applicants')).d[0].id; assert.equal((await call('tech', 'GET', '/applicants')).d.length, 0); assert.equal((await call('tech', 'GET', `/applicants/${id}`)).s, 404); assert.equal((await call('mem', 'GET', `/applicants/${id}`)).s, 404)
  const mv = (w: string, to: string, x = {}) => call(w, 'POST', `/applicants/${id}/move`, { to, ...x })
  await mv('design', 'shortlisted'); assert.equal((await mv('design', 'interview')).s, 400); assert.equal((await mv('design', 'interview', { interview_at: soon(24), interviewer: ids.mem })).s, 200)
  assert.equal((await call('mem', 'GET', `/applicants/${id}`)).s, 200); assert.equal((await mv('mem', 'rejected')).s, 403)
  await call('mem', 'PUT', `/applicants/${id}/review`, { scores: { Curiosity: 5 }, note: 'good' }); const seen = (await call('design', 'GET', `/applicants/${id}`)).d; assert.equal(seen.hidden, 1); assert.equal(seen.reviews.length, 0)
  assert.equal((await mv('design', 'proposed', { offer_team: 'design', offer_title: 'Posters' })).s, 200); assert.equal((await mv('design', 'selected')).s, 403); assert.equal((await mv('pres', 'selected')).s, 200)
  const m = (await call('pres', 'GET', '/outbox')).d.find((x: any) => x.subject.startsWith('Welcome')), link = m.body.match(/invite\/(\S+)/)[1]
  await join('words', 'lead-content', 'content'); const hid = (await call('words', 'GET', '/outbox')).d.find((x: any) => x.id == m.id); assert.equal(hid.body, ''); assert.equal(hid.locked, true, 'a welcome link is not shown to someone who only sends messages')
  await call('pres', 'POST', '/outbox', { name: 'S', email: 's@example.com', subject: 'Hall', body: 'Is it free?' }); assert.ok((await call('words', 'GET', '/outbox')).d.some((x: any) => x.body && !x.locked), 'messages people wrote still show')
  for (const [how, path, b] of [['PATCH', '/outbox/' + m.id, { email: 'thief@example.com' }], ['DELETE', '/outbox/' + m.id, undefined], ['POST', '/outbox/sent', { ids: [m.id], sent: true }]] as const) assert.equal((await call('words', how, path, b)).s, 403)
  assert.equal((await call(null, 'POST', '/public/invite/' + link, { password: PW })).s, 200); assert.equal((await call(null, 'POST', '/public/invite/' + link, { password: PW })).s, 404); for (const w of ['design', 'tech']) assert.equal((await call(w, 'GET', '/outbox')).s, 200, 'every team lead has the Outbox'); for (const w of ['mem', 'vol']) assert.equal((await call(w, 'GET', '/outbox')).s, 403)
})
test('leaving the crew ends the session', async () => {
  await join('bye', 'member', 'tech'); assert.equal((await call('pres', 'PATCH', `/people/${ids.bye}`, { active: false })).s, 200); assert.equal((await call('bye', 'GET', '/me')).s, 401)
})

test('the homepage sees only what is public, and a shared event link names the event safely', async () => {
  assert.equal((await call(null, 'GET', '/public/now')).s, 200)
  const hidden = (await call('pres', 'POST', '/events', { title: 'Secret plan', about: 'About it', summary: 's', starts_at: soon(1), place: 'Hall', capacity: 5, team: 'events' })).d
  const e = await openEvent(5, { title: 'A <b>"bold"</b> night', starts_at: soon(30) })
  const d = (await call(null, 'GET', '/public/now')).d; assert.equal(d.event.slug, e.slug); assert.equal(d.event.seats_left, 5)
  assert.deepEqual(Object.keys(d.event).filter(k => /_by|lead|id$/.test(k)), [])
  const page = (p: string) => shell(db, '<title>HWI SIST</title>', p, 'https://hwi.test'), h = await page('/e/' + e.slug)
  assert.ok(h.includes('&#60;b&#62;') && !h.includes('<b>') && h.includes('https://hwi.test/og.png'))
  assert.ok(!(await page('/e/' + hidden.slug)).includes('Secret')); assert.match(await page('/app/people'), /<title>HWI SIST<\/title>$/); assert.doesNotMatch(await page('/app/people'), /og:/)
})
test('president and vice president can move, change and delete anything', async () => {
  await join('vp', 'vice', null)
  const ok = async (m: string, p: string, b?: unknown) => { const r = await call('vp', m, p, b); assert.equal(r.s, 200, `${m} ${p}: ${JSON.stringify(r.d)}`); return r.d }
  // money: their own request, any order, and back again
  const m = await ok('POST', '/money', { kind: 'budget', title: 'Own', amount: 500, note: '', receipt: '', team: null, event_id: null })
  await ok('POST', `/money/${m.id}/decide`, { to: 'paid', decision: '' }); await ok('PATCH', `/money/${m.id}`, { amount: 700 }); await ok('POST', `/money/${m.id}/decide`, { to: 'pending', decision: '' })
  assert.equal((await call('mem', 'PATCH', `/money/${m.id}`, { amount: 1 })).s, 403); assert.equal((await call('exec', 'DELETE', `/money/${m.id}`)).s, 404)
  await ok('DELETE', `/money/${m.id}`)
  // events: a seat past the limit, any stage, then gone with everything in it
  const e = await openEvent(1); await reg(e.slug, ['va']); const w = (await reg(e.slug, ['vb'])).d; assert.equal(w.status, 'waitlisted')
  const second = (await ok('GET', `/events/${e.id}/entries`)).find((n: any) => n.status == 'waitlisted')
  assert.equal((await call('design', 'POST', `/events/${e.id}/entries/${second.id}/seat`)).s, 403); await ok('POST', `/events/${e.id}/entries/${second.id}/seat`); assert.equal((await ok('GET', `/events/${e.id}`)).seats, 2)
  await ok('PATCH', `/events/${e.id}/attendees/${second.people[0].id}`, { name: 'Fixed', email: 'vb@example.com' })
  await ok('POST', `/events/${e.id}/checkin`, { code: w.tickets[0].code }); await ok('POST', `/events/${e.id}/move`, { to: 'done' }); await ok('POST', `/events/${e.id}/certificates`)
  await call(null, 'POST', `/public/ticket/${w.tickets[0].code}/feedback`, { rating: 4, good: '', better: '' }); await ok('POST', '/tasks', { title: 'Tied', event_id: e.id })
  await ok('POST', `/events/${e.id}/move`, { to: 'draft' }); assert.equal((await call('exec', 'DELETE', `/events/${e.id}`)).s, 403); await ok('DELETE', `/events/${e.id}`); assert.equal((await call('vp', 'GET', `/events/${e.id}`)).s, 404)
  // people: a new email needs a new link, and a deleted person's work stays
  await join('gone', 'member', 'design'); const t = await ok('POST', '/tasks', { title: 'Left behind', assignee: ids.gone }); await call('gone', 'POST', `/tasks/${t.id}/comments`, { body: 'hi' })
  const moved = await ok('PATCH', `/people/${ids.gone}`, { email: 'new@example.com' }); assert.ok(moved.link); assert.equal((await call('gone', 'GET', '/me')).s, 401)
  assert.equal((await call('exec', 'DELETE', `/people/${ids.gone}`)).s, 403); await ok('DELETE', `/people/${ids.gone}`); assert.equal((await ok('GET', `/tasks/${t.id}`)).assignee, null)
  await ok('PATCH', `/people/${ids.pres}`, { title: 'President' }); assert.equal((await call('vp', 'DELETE', `/people/${ids.vp}`)).s, 409)
  assert.equal((await call('vp', 'PATCH', '/roles/president', { caps: [] })).s, 409)
  // roles and teams
  const r = await ok('POST', '/roles', { name: 'Adviser', rank: 2 }); await ok('PATCH', `/roles/${r.id}`, { caps: ['club.view', 'delete'], all_teams: true })
  assert.equal((await call('exec', 'PATCH', `/people/${ids.exec}`, { role: r.id })).s, 403, 'an executive can’t pick up a permission they lack')
  await join('adv', r.id, null); assert.equal((await call('exec', 'POST', `/people/${ids.adv}/link`)).s, 403); assert.equal((await call('vp', 'DELETE', `/roles/${r.id}`)).s, 409)
  await ok('PATCH', `/people/${ids.adv}`, { role: 'member' }); await ok('DELETE', `/roles/${r.id}`)
  await ok('POST', '/teams', { name: 'Short lived', color: '#111111', ink: '#ffffff', active: true }); const tm = (await ok('GET', '/me')).teams.find((x: any) => x.name == 'Short lived')
  await ok('PATCH', `/people/${ids.adv}`, { team: tm.id }); await ok('DELETE', `/teams/${tm.id}`)
  // applications and messages
  await ok('PATCH', '/settings', { recruiting: true }); assert.equal((await call(null, 'POST', '/public/apply', { name: 'Ann', email: 'ann@example.com', year: '1st year', course: 'x', first_team: 'tech', second_team: null, consent: true, answers: { 'Why do you want to join?': 'y' } })).s, 200)
  const a = (await ok('GET', '/applicants')).find((x: any) => x.name == 'Ann'); assert.equal((await call('vp', 'POST', `/applicants/${a.id}/move`, { to: 'selected' })).s, 400)
  await ok('PATCH', `/applicants/${a.id}`, { course: 'CSE' }); await ok('POST', `/applicants/${a.id}/move`, { to: 'proposed', offer_team: 'tech' }); await ok('POST', `/applicants/${a.id}/move`, { to: 'new' }); await ok('DELETE', `/applicants/${a.id}`)
  const l = await ok('POST', '/outbox', { name: '', email: 'x@example.com', subject: 'Hi', body: 'There' }); await ok('PATCH', `/outbox/${l.id}`, { subject: 'Hello' }); await ok('DELETE', `/outbox/${l.id}`)
  // their own email, with their password
  assert.equal((await call('vp', 'POST', '/profile/email', { email: 'vp2@example.com', old: 'b'.repeat(43), password: PW })).s, 403); await ok('POST', '/profile/email', { email: 'vp2@example.com', old: PW, password: PW })
  assert.equal((await call(null, 'POST', '/public/login', { email: 'vp2@example.com', password: PW })).s, 200)
})
test('a crew profile and its photo are public only while that person says so', async () => {
  const pic = '/9j/' + 'A'.repeat(400), me = { name: 'mem', bio: 'Hi', late: 'awake', ask: 'fonts', link: '', publish: false }, crew = async () => (await call(null, 'GET', '/public/crew')).d as any[]
  assert.equal((await call(null, 'PUT', '/profile/photo', { data: pic })).s, 401)
  for (const data of ['iVBORw0KGgo=', '/9j/<script>', '/9j/' + 'A'.repeat(195_000)]) assert.equal((await call('mem', 'PUT', '/profile/photo', { data })).s, 400)
  assert.equal((await call('mem', 'PUT', '/profile/photo', { data: pic })).s, 200); assert.equal((await call('mem', 'PATCH', '/profile', me)).s, 200)
  const v = (await call('mem', 'GET', '/me')).d.me.photo; assert.ok(v.length >= 16)
  assert.deepEqual(await crew(), []); assert.equal((await call(null, 'GET', '/public/photo/' + v)).s, 404, 'a private photo has no public address')
  await call('mem', 'PATCH', '/profile', { ...me, publish: true })
  const [p] = await crew(); assert.deepEqual(Object.keys(p).sort(), ['ask', 'bio', 'late', 'link', 'name', 'photo', 'socials', 'team', 'title']); assert.equal(p.late, 'awake')
  const r = REAL ? null : await app.request('/api/public/photo/' + v); if (r) { assert.equal(r.status, 200); assert.equal(r.headers.get('content-type'), 'image/jpeg'); assert.equal((await r.arrayBuffer()).byteLength, 303) }
  assert.equal((await call('design', 'DELETE', `/people/${ids.mem}/photo`)).s, 403); assert.equal((await call('pres', 'DELETE', `/people/${ids.mem}/photo`)).s, 200)
  assert.equal((await crew())[0].photo, ''); assert.equal((await call(null, 'GET', '/public/photo/' + v)).s, 404); await call('mem', 'PATCH', '/profile', me)
})
test('the first welcome is remembered for each person, not each device', async () => {
  assert.equal((await call(null, 'POST', '/welcome')).s, 401)
  assert.equal((await call('vol', 'GET', '/me')).d.me.welcomed, false)
  assert.equal((await call('vol', 'POST', '/welcome')).s, 200); assert.equal((await call('vol', 'POST', '/welcome')).s, 200)
  assert.equal((await call('vol', 'GET', '/me')).d.me.welcomed, true); assert.equal((await call('mem', 'GET', '/me')).d.me.welcomed, false)
})
test('a seat given up after registration closes goes to the next in line', async () => {
  const e = await openEvent(1, { team_min: 1, team_max: 1 }), one = (n: string) => call(null, 'POST', `/public/events/${e.slug}/register`, { team_name: '', people: [{ name: n, email: n + '@late.example.com' }], answers: {}, idem: crypto.randomUUID() })
  const a = (await one('first')).d, b = (await one('second')).d; assert.equal(a.status, 'confirmed'); assert.equal(b.status, 'waitlisted')
  assert.equal((await call('pres', 'POST', `/events/${e.id}/move`, { to: 'approved' })).s, 200); assert.equal((await call(null, 'POST', `/public/ticket/${a.tickets[0].code}/cancel`)).s, 200)
  assert.equal((await call(null, 'GET', '/public/ticket/' + b.tickets[0].code)).d.status, 'confirmed')
})
test('an event can start after its registration is closed, without opening it again', async () => {
  const e = await openEvent(5, { team: 'design' }); for (const to of ['approved', 'live', 'done']) assert.equal((await call('design', 'POST', `/events/${e.id}/move`, { to })).s, 200, to)
})

test('a new event comes with the club checklist, and its due dates follow the event', async () => {
  const start = new Date(Date.now() + 40 * 864e5).toISOString(), e = (await call('pres', 'POST', '/events', { title: 'Checklist event', about: 'About it', starts_at: start, team: 'events', place: 'Hall', capacity: 5 })).d
  const mine = async () => (await call('pres', 'GET', '/tasks?event=' + e.id)).d; assert.equal((await mine()).length, 0, 'an idea brings no tasks'); assert.ok((await call('pres', 'POST', `/events/${e.id}/checklist`)).d.added >= 10)
  const t = (await mine()).find((x: any) => x.title == 'Book the venue')
  assert.equal(t.due, new Date(+new Date(start) - 21 * 864e5).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' }))
  assert.equal(t.assignee, ids.pres, 'the person in charge holds them until they hand them out')
  const later = new Date(+new Date(start) + 7 * 864e5).toISOString()
  assert.equal((await call('pres', 'PATCH', '/events/' + e.id, { starts_at: later })).s, 200)
  assert.equal((await mine()).find((x: any) => x.title == 'Book the venue').due, new Date(+new Date(later) - 21 * 864e5).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' }))
  assert.equal((await call('pres', 'POST', `/events/${e.id}/checklist`)).d.added, 0, 'adding it again adds nothing twice')
  const bare = (await call('pres', 'POST', '/events', { title: 'No checklist', about: 'About it', checklist: false })).d; assert.equal(bare.checklist, false, 'an event can go without it')
  const l = (await call('pres', 'GET', `/events/${bare.id}/checklist`)).d; assert.ok(l.length >= 10 && l.every((i: any) => !i.have))
  assert.equal((await call('pres', 'POST', `/events/${bare.id}/checklist`, { titles: ['Book the venue', 'Announce it'] })).d.added, 2, 'only what was picked')
  assert.deepEqual((await call('pres', 'GET', `/events/${bare.id}/checklist`)).d.filter((i: any) => i.have).map((i: any) => i.title).sort(), ['Announce it', 'Book the venue'])
  // approved, then the date falls through: it can still be changed, or cleared until it's confirmed
  await db.all('insert into polls(event_id,yes,no,closed) values($1,2,1,true) on conflict(event_id) do update set closed=true', [e.id]); for (const to of ['proposed', 'approved']) assert.equal((await call('pres', 'POST', `/events/${e.id}/move`, { to })).s, 200)
  assert.equal((await call('pres', 'PATCH', '/events/' + e.id, { title: 'Checklist event, renamed', place: 'Hall 2' })).s, 200)
  assert.equal((await call('pres', 'PATCH', '/events/' + e.id, { days: [], starts_at: null, ends_at: null })).s, 200)
  const n = (await call('pres', 'GET', '/events/' + e.id)).d; assert.equal(n.starts_at, null); assert.equal(n.title, 'Checklist event, renamed')
  assert.equal((await mine()).find((x: any) => x.title == 'Book the venue').due, null, 'no date, no due date')
  const copy = (await call('pres', 'POST', `/events/${e.id}/copy`)).d; assert.equal(copy.status, 'draft'); assert.notEqual(copy.slug, n.slug)
})

test('a multi-day event spans its days, and each day has its own check-in', async () => {
  const t0 = Date.now(), d = (h: number) => new Date(t0 + h * 36e5).toISOString()
  assert.equal((await call('pres', 'POST', '/events', { title: 'Bad days', about: 'About it', days: [{ label: '', place: '', starts_at: d(50), ends_at: d(49) }] })).s, 400)
  const e = await openEvent(10, { starts_at: undefined, days: [{ label: 'Day two', place: '', starts_at: d(72), ends_at: d(80) }, { label: 'Day one', place: 'Lab', starts_at: d(48), ends_at: d(56) }] })
  const v = (await call('pres', 'GET', '/events/' + e.id)).d
  assert.equal(v.days[0].label, 'Day one', 'days are kept in order'); assert.equal(+new Date(v.starts_at), +new Date(d(48))); assert.equal(+new Date(v.ends_at), +new Date(d(80)))
  const k = (await reg(e.slug, ['twoday'])).d.tickets[0].code
  assert.equal((await call('pres', 'POST', `/events/${e.id}/checkin`, { code: k, day: 0 })).d.ok, true)
  assert.equal((await call('pres', 'POST', `/events/${e.id}/checkin`, { code: k, day: 0 })).d.why, 'Already checked in')
  assert.equal((await call('pres', 'POST', `/events/${e.id}/checkin`, { code: k, day: 1 })).d.ok, true, 'the next day is a new check-in')
  assert.equal((await call('pres', 'POST', `/events/${e.id}/checkin`, { code: k, day: 5 })).s, 400)
  assert.equal((await call('pres', 'GET', `/events/${e.id}/door?day=1`)).d.arrived, 1)
  assert.equal((await call('pres', 'POST', `/events/${e.id}/checkin/undo`, { code: k, day: 1 })).s, 200)
  const r = (await call('pres', 'GET', `/events/${e.id}/report`)).d; assert.deepEqual(r.by_day, [{ day: 0, n: 1 }]); assert.equal(r.every, 0); assert.equal(r.arrived, 1)
})

test('the form asks what the crew set, of the team or of each person, and checks the answers', async () => {
  const questions = [{ label: 'Department', type: 'short', required: true, per: 'person' }, { label: 'Phone', type: 'phone', required: true }, { label: 'Tracks', type: 'many', options: ['AI', 'Web'], required: false }, { label: 'Rules', type: 'yes', required: true }, { label: 'Read this', type: 'note', required: false }]
  assert.equal((await call('pres', 'POST', '/events', { title: 'Twice', about: 'About it', questions: [questions[0], questions[0]] })).s, 400, 'the same question twice is refused')
  const e = await openEvent(10, { team_min: 2, team_max: 3, questions }), people = (dep?: string) => ['f1', 'f2'].map(n => ({ name: n, email: n + '@example.com', answers: dep ? { Department: dep } : {} }))
  const go = (answers: object, dep?: string) => call(null, 'POST', `/public/events/${e.slug}/register`, { team_name: 'Formers', people: people(dep), answers, idem: randomUUID() })
  assert.equal((await go({ Phone: '+91 98765 43210', Rules: 'Yes' })).s, 400, 'each person needs a department')
  assert.equal((await go({ Phone: 'call me', Rules: 'Yes' }, 'CSE')).s, 400, 'a phone question needs a phone number')
  assert.equal((await go({ Phone: '+91 98765 43210', Rules: 'Yes', Tracks: 'AI\nCooking' }, 'CSE')).s, 400)
  assert.equal((await go({ Phone: '+91 98765 43210', Tracks: 'AI' }, 'CSE')).s, 400, 'the rules have to be ticked')
  assert.equal((await go({ Phone: '+91 98765 43210', Rules: 'Yes', Tracks: 'Web\nAI' }, 'CSE')).d.status, 'confirmed')
  const n = (await call('pres', 'GET', `/events/${e.id}/entries`)).d[0]
  assert.equal(n.answers.Tracks, 'AI\nWeb', 'choices are kept in the order they were offered'); assert.equal(n.people[0].answers.Department, 'CSE')
  assert.match((await call('pres', 'GET', `/events/${e.id}/export.csv`)).d, /"Department".*"CSE"/s)
})

test('the public page is the crew’s to shape, with safe links only', async () => {
  const e = await openEvent(5)
  assert.equal((await call('pres', 'PATCH', '/events/' + e.id, { page: { cover: 'http://example.com/x.jpg' } })).s, 400)
  assert.equal((await call('pres', 'PATCH', '/events/' + e.id, { page: { blocks: [{ type: 'links', title: '', body: '', items: [{ title: 'x', link: 'javascript:alert(1)' }] }] } })).s, 400)
  const page = { tone: 'black', cover: 'https://example.com/x.jpg', hide: ['seats'], blocks: [{ type: 'faq', title: 'FAQ', body: '', items: [{ title: 'Food?', text: 'Yes.' }] }] }
  assert.equal((await call('pres', 'PATCH', '/events/' + e.id, { page })).s, 200)
  assert.deepEqual((await call(null, 'GET', '/public/events/' + e.slug)).d.page, page)
  assert.equal((await call('mem', 'PATCH', '/events/' + e.id, { page })).s, 403)
})

test('the crew can write to everyone with a seat', async () => {
  const e = await openEvent(1); await reg(e.slug, ['seat1']); await reg(e.slug, ['wait1'])
  const r = await call('pres', 'POST', `/events/${e.id}/message`, { to: 'seated', subject: 'Bring a laptop', body: 'See you there.' }); assert.equal(r.d.sent, 1)
  const m = (await call('pres', 'GET', '/outbox')).d, all = Array.isArray(m) ? m : m.list ?? m.waiting ?? []
  assert.ok(JSON.stringify(all).includes('Bring a laptop'))
  assert.equal((await call('vol', 'POST', `/events/${e.id}/message`, { to: 'seated', subject: 'x', body: 'y' })).s, 403)
})

test('a meeting can be just for the club leads, and only leads see it coming up', async () => {
  const m = (await call('pres', 'POST', '/meetings', { title: 'Leads sync', starts_at: soon(5), place: 'Room 1', team: null, leads: true, agenda: '' })).d
  assert.equal(m.leads, true)
  assert.ok((await call('design', 'GET', '/today')).d.meetings.some((x: any) => x.id == m.id), 'a department lead sees it')
  assert.ok(!(await call('mem', 'GET', '/today')).d.meetings.some((x: any) => x.id == m.id), 'a member doesn’t')
  assert.equal((await call('design', 'POST', '/meetings', { title: 'Mine', starts_at: soon(5), place: '', team: null, leads: true, agenda: '' })).s, 403, 'only people over every team can call one')
})

test('profiles take LinkedIn, GitHub and Instagram as a link or a username', async () => {
  assert.equal((await call('mem', 'PATCH', '/profile', { name: 'Sample Member', bio: '', late: '', ask: '', link: '', publish: false, socials: { linkedin: 'linkedin.com/in/sample-member/', github: '@samplemember', instagram: 'https://www.instagram.com/sample.member' } })).s, 200)
  const me = (await call('mem', 'GET', '/me')).d.me
  assert.deepEqual(me.socials, { linkedin: 'https://www.linkedin.com/in/sample-member', github: 'https://www.github.com/samplemember', instagram: 'https://www.instagram.com/sample.member' })
  assert.equal((await call('mem', 'PATCH', '/profile', { name: 'Sample Member', bio: '', late: '', ask: '', link: '', publish: false, socials: { github: 'https://evil.example/github.com' } })).s, 400, 'another site is refused')
  assert.equal((await call('mem', 'PATCH', '/profile', { name: 'Sample Member', bio: '', late: '', ask: '', link: '', publish: false, socials: { linkedin: 'javascript:alert(1)' } })).s, 400)
})

test('a meeting can be for picked people only, and only they see it', async () => {
  const m = (await call('pres', 'POST', '/meetings', { title: 'Picked', starts_at: soon(6), place: '', team: null, agenda: '' })).d
  assert.equal((await call('pres', 'PATCH', `/meetings/${m.id}`, { invited: [ids.mem] })).s, 200)
  assert.ok((await call('mem', 'GET', '/today')).d.meetings.some((x: any) => x.id == m.id))
  assert.ok(!(await call('vol', 'GET', '/today')).d.meetings.some((x: any) => x.id == m.id))
  assert.equal((await call('pres', 'GET', `/meetings/${m.id}/emails`)).d.length, 1)
  assert.equal((await call('mem', 'GET', `/meetings/${m.id}/emails`)).s, 403)
})

test('certificates: winners and crew by hand, a design per event, emailed once', async () => {
  const e = (await call('pres', 'POST', '/events', { title: 'Cert night', about: 'About it', team: null, checklist: false })).d
  assert.equal((await call('pres', 'POST', `/events/${e.id}/certificates/one`, { kind: 'winner', name: 'W', note: 'first place' })).s, 409, 'not before it starts')
  await db.all(`update events set status='done' where id=$1`, [e.id])
  const w = (await call('pres', 'POST', `/events/${e.id}/certificates/one`, { kind: 'winner', name: 'Win Ner', note: 'first place', email: 'win@example.com' })).d
  assert.equal((await call('pres', 'PUT', `/events/${e.id}/cert`, { design: { style: 'bold', texts: { winner: { heading: 'Champion', body: 'for {note}' } } } })).s, 200)
  assert.equal((await call('pres', 'PUT', `/events/${e.id}/cert`, { design: { logo: 'javascript:alert(1)' } })).s, 400)
  const v = (await call(null, 'GET', `/public/verify/${w.code}`)).d
  assert.equal(v.design.style, 'bold'); assert.equal(v.design.texts.winner.heading, 'Champion'); assert.ok(v.design.texts.participant.heading, 'the rest follows the club')
  assert.equal((await call('pres', 'POST', `/events/${e.id}/certificates/mail`)).d.mailed, 1)
  assert.equal((await call('pres', 'POST', `/events/${e.id}/certificates/mail`)).d.mailed, 0, 'not twice')
  assert.equal((await call('mem', 'PUT', `/events/${e.id}/cert`, { design: {} })).s, 403)
})

test('certificates: a pasted list goes out once, and links to the ticket when the email matches', async () => {
  const e = await openEvent(5), t = (await reg(e.slug, ['listed'])).d.tickets[0], people = [{ name: 'Listed', note: 'first place', email: 'listed@example.com' }, { name: 'No Mail', note: 'second place', email: '' }, { name: 'no mail', note: 'second place', email: '' }]
  const go = (who = 'pres') => call(who, 'POST', `/events/${e.id}/certificates/many`, { kind: 'winner', people })
  assert.equal((await go()).s, 409, 'not before it starts'); await db.all(`update events set status='done' where id=$1`, [e.id])
  assert.equal((await go('mem')).s, 403); assert.deepEqual((await go()).d, { issued: 2, skipped: 1 }); assert.deepEqual((await go()).d, { issued: 0, skipped: 3 })
  const k = (await call(null, 'GET', '/public/ticket/' + t.code)).d.certificate; assert.ok(k)
  assert.match(await shell(db, '<title>x</title>', '/verify/' + k, 'https://s'), /og:title" content="Listed: Event/)
  await db.all('update certificates set revoked=true where code=$1', [k]); assert.doesNotMatch(await shell(db, '<title>x</title>', '/verify/' + k, 'https://s'), /Listed/)
})
test('a ticket gives a calendar file, one entry a day', async () => {
  const day = (h: number, label: string) => ({ label, starts_at: soon(h), ends_at: soon(h + 5), place: 'Lab, 2nd floor' })
  const e = await openEvent(5, { title: 'Build; ship, repeat ' + 'é'.repeat(60), days: [day(48, 'Build'), day(72, '')] }), t = (await reg(e.slug, ['cal'])).d.tickets[0], r = await call(null, 'GET', `/public/ticket/${t.code}/calendar.ics`)
  assert.equal(r.s, 200); assert.equal(r.d.match(/BEGIN:VEVENT/g).length, 2); assert.ok(r.d.split('\r\n').every((l: string) => Buffer.byteLength(l) <= 75))
  const flat = r.d.replaceAll('\r\n ', ''); assert.match(flat, /SUMMARY:Build\\; ship\\, repeat é+\\, Build/); assert.match(flat, /LOCATION:Lab\\, 2nd floor/); assert.ok(flat.includes('/t/' + t.code))
  await call(null, 'POST', `/public/ticket/${t.code}/cancel`); assert.equal((await call(null, 'GET', `/public/ticket/${t.code}/calendar.ics`)).s, 409)
})
test('reminders go once, the day before, only to people with a seat, and only when asked for', async () => {
  const e = await openEvent(1, { starts_at: soon(20), closes_at: soon(10) }); await reg(e.slug, ['rem1']); await reg(e.slug, ['rem2'])
  const got = async () => (await db.all(`select email from outbox where subject=$1`, ['Coming up: ' + e.title])).map(x => x.email)
  await remind(db, 'https://s'); assert.deepEqual(await got(), [])
  assert.equal((await call('pres', 'PATCH', `/events/${e.id}`, { remind: true })).s, 200)
  await Promise.all([remind(db, 'https://s'), remind(db, 'https://s')]); assert.deepEqual(await got(), ['rem1@example.com'])
  await db.all(`update events set starts_at=now()+interval '5 days' where id=$1`, [e.id]); await remind(db, 'https://s'); assert.equal((await got()).length, 1, 'not yet')
  await db.all(`update events set starts_at=now()+interval '20 hours', reminded_at=now()-interval '4 days' where id=$1`, [e.id]); await remind(db, 'https://s'); assert.equal((await got()).length, 2, 'moved, so reminded again')
})

test('certificates: things placed by hand are kept, and checking one gives the public address', async () => {
  const e = (await call('pres', 'POST', '/events', { title: 'Placed', about: 'About it', team: null, checklist: false })).d, put = (layout: unknown) => call('pres', 'PUT', `/events/${e.id}/cert`, { design: { layout } })
  await db.all(`update events set status='done' where id=$1`, [e.id])
  const x = (await call('pres', 'POST', `/events/${e.id}/certificates/one`, { kind: 'guest', name: 'G', note: 'a speaker' })).d
  const layout = { landscape: { at: { name: { x: 12.5, y: 40, w: 60, z: 1.4, align: 'left', color: '#ff0000' }, qr: { x: 80, y: 70, w: 12 } }, extra: [{ x: 5, y: 5, w: 20, text: 'With {club}', image: '' }] } }
  assert.equal((await put(layout)).s, 200)
  const v = (await call(null, 'GET', '/public/verify/' + x.code)).d
  assert.deepEqual(v.design.layout, layout); assert.match(v.site, /^http/)
  assert.equal((await call('pres', 'GET', `/events/${e.id}/certificates`)).d.event.site, v.site, 'printed codes use the same address')
  assert.equal((await call(null, 'GET', '/public/verify/' + encodeURIComponent(` ${x.code.slice(0, 5).toLowerCase()}-${x.code.slice(5)} `))).d.name, 'G', 'typed by hand')
  const no = await call(null, 'GET', '/public/verify/NOPE'); assert.equal(no.s, 404); assert.match(no.d.error, /No certificate/)
  assert.equal((await put({ landscape: { at: { name: { x: 400, y: 0, w: 10 } }, extra: [] } })).s, 400, 'off the page')
  assert.equal((await put({ landscape: { at: { other: { x: 1, y: 0, w: 10 } }, extra: [] } })).s, 400)
  assert.equal((await put({ landscape: { at: {}, extra: [{ x: 1, y: 1, w: 10, text: '', image: 'javascript:alert(1)' }] } })).s, 400)
})
test('outbox: leads can send, but never open someone’s private links', async () => {
  for (const path of ['/my/abc', '/find/abc', '/app/invite/abc']) {
    const m = await db.one(`insert into outbox(name,email,subject,body,kind) values('A','a@example.com','s',$1,'event') returning id`, ['Open this: http://test' + path]), see = async (w: string) => (await call(w, 'GET', '/outbox')).d.find((x: any) => x.id == m!.id)
    assert.equal((await see('tech')).locked, true, path); assert.equal((await see('tech')).body, ''); assert.match((await see('pres')).body, /abc/)
    assert.equal((await call('tech', 'PATCH', '/outbox/' + m!.id, { email: 'thief@example.com' })).s, 403); assert.equal((await call('tech', 'POST', '/outbox/sent', { ids: [m!.id], sent: true })).s, 403)
  }
  const own = (await call('tech', 'POST', '/outbox', { name: 'B', email: 'b@example.com', subject: 'Hello', body: 'Your ticket: http://test/t/ABC' })).d.id; assert.match((await call('tech', 'GET', '/outbox')).d.find((x: any) => x.id == own).body, /ticket/)
})
test('outbox: clubs that already exist give it to their leads once, and unticking it later sticks', async () => {
  const sql = readFileSync(new URL('./schema.sql', import.meta.url), 'utf8').split('-- every team lead can use the Outbox.')[1].split('-- an event')[0].split('\n').slice(1).join('\n'), who = async () => (await db.all(`select id from roles where caps @> '["outbox.send"]' and rank>=3 order by id`)).map(x => x.id), take = () => db.all(`update roles set caps=caps-'outbox.send' where rank=3`)
  const before = await who(); await take(); await db.all(`delete from settings where key='leads_outbox'`); assert.deepEqual(await who(), [])
  await db.all(sql); assert.deepEqual(await who(), before); assert.ok(before.includes('lead-pr') && !before.includes('member'))
  await take(); await db.all(sql); assert.deepEqual(await who(), []); await db.all(`update roles set caps=caps||'["outbox.send"]'::jsonb where rank=3`)
})

test('only the crew app can be installed, and what it points at exists', async () => {
  const html = readFileSync('web/index.html', 'utf8'), page = (p: string) => shell(db, html, p, 'https://s')
  for (const p of ['/app', '/app/events/1']) { const h = await page(p); assert.match(h, /rel="manifest"/); assert.match(h, /viewport-fit=cover/) }
  for (const p of ['/apply', '/e', '/t/x', '/my']) assert.doesNotMatch(await page(p), /rel="manifest"/)
  const m = JSON.parse(readFileSync('../prototype/app.webmanifest', 'utf8')); for (const f of [...m.icons.map((i: any) => i.src), '/sw.js', '/offline.html', '/vendor/anybody.woff2']) assert.ok(existsSync('../prototype' + f), f)
  assert.equal(m.scope, '/', 'public pages open inside the installed app, without a browser bar')
  assert.match(await page('/app'), /id="splash"/); assert.doesNotMatch(await page('/e'), /id="splash"/, 'the opening screen is only for opening the app')
})

test('a page lists only the code and questions its address needs', async () => {
  const html = '<title>x</title><link rel="modulepreload" href="/a.js" data-for="public club"><link rel="modulepreload" href="/b.js" data-for="work welcome"></head>', page = (p: string, c?: string) => shell(db, html, p, 'https://s', c), IN = 'x=1; hwi=abc'
  const e = await page('/e'); assert.match(e, /a\.js/); assert.doesNotMatch(e, /b\.js|data-for/); assert.match(e, /as="fetch" crossorigin href="\/api\/public\/events"/)
  const w = await page('/app/work', IN); assert.match(w, /b\.js/); assert.doesNotMatch(w, /a\.js/); assert.match(w, /\/api\/tasks"/)
  const out = await page('/app'); assert.doesNotMatch(out, /\.js|api\/today/); assert.match(out, /api\/public\/state/)
  assert.doesNotMatch(await page('/e/"><script>'), /api\//)
})
test('nothing on the site is fetched from Google', () => {
  assert.doesNotMatch(CSP, /google|gstatic/); for (const f of ['web/index.html', ...['index', 'home', 'team', 'privacy', 'offline'].map(n => `../prototype/${n}.html`)]) assert.doesNotMatch(readFileSync(f, 'utf8'), /googleapis|gstatic/, f)
  for (const f of ['hanken.woff2', 'hanken-more.woff2', 'hanken-OFL.txt']) assert.ok(existsSync('../prototype/vendor/' + f), f)
})
// ---------- the security audit of 25 December 2026
test('safety: executives can’t open each other’s accounts, and old links die with the person who made them', async () => {
  await join('exec2', 'executive', null); const at = (id: number) => `/people/${id}`
  assert.equal((await call('exec', 'POST', at(ids.exec2) + '/link')).s, 403); assert.equal((await call('exec', 'PATCH', at(ids.exec2), { email: 'mine@example.com' })).s, 403)
  assert.equal((await call('exec', 'POST', '/people', { name: 'Sock', email: 'sock@example.com', role: 'executive', team: null, title: '' })).s, 403); assert.equal((await call('exec', 'PATCH', at(ids.mem), { role: 'executive' })).s, 403)
  assert.equal((await call('exec', 'PATCH', at(ids.exec2), { role: 'executive', title: 'Exec' })).s, 200, 'a save that keeps the role still works')
  const link = async (who: string, id: number) => { const r = await call(who, 'POST', at(id) + '/link'); assert.equal(r.s, 200); return '/public/invite/' + r.d.link.split('/').pop() }
  let l = await link('exec2', ids.vol); assert.equal((await call(null, 'GET', l)).s, 200); assert.equal((await call('pres', 'PATCH', at(ids.exec2), { active: false })).s, 200); assert.equal((await call(null, 'POST', l, { password: PW })).s, 404, 'their links go with them')
  l = await link('pres', ids.vol); assert.equal((await call('vol', 'POST', '/profile/password', { old: PW, password: PW })).s, 200); assert.equal((await call(null, 'GET', l)).s, 404, 'a new password ends old links')
})
test('safety: a lead sees that the site’s emails exist, and nothing in them', async () => {
  const e = await openEvent(5), t = (await reg(e.slug, ['quiet'])).d.tickets[0].code, m = await db.one(`select id from outbox where body like $1`, ['%' + t]), see = async (w: string) => (await call(w, 'GET', '/outbox')).d.find((x: any) => x.id == m!.id)
  const d = await see('design'); assert.equal(d.locked, true); assert.ok(!JSON.stringify(d).includes('quiet')); assert.ok(!JSON.stringify(d).includes(t)); assert.match((await see('pres')).body, new RegExp(t))
  for (const [how, path, b] of [['PATCH', '/outbox/' + m!.id, { email: 'thief@example.com' }], ['DELETE', '/outbox/' + m!.id, undefined], ['POST', '/outbox/sent', { ids: [m!.id], sent: true }], ['POST', '/outbox/send', { ids: [m!.id] }]] as const) assert.ok([403, 409].includes((await call('design', how, path, b)).s), path)
  assert.equal((await db.one('select email from outbox where id=$1', [m!.id]))!.email, 'quiet@example.com')
})
test('safety: closed meetings stay closed, and yes to an amount means that amount', async () => {
  const mk = async (x: object) => (await call('pres', 'POST', '/meetings', { title: 'Zq private', starts_at: soon(5), place: '', team: null, agenda: '', ...x })).d.id, a = await mk({ leads: true }), b = await mk({ invited: [ids.vol, ids.tech] }), open = await mk({})
  const see = async (w: string) => { const l = (await call(w, 'GET', '/meetings')).d.map((x: any) => x.id), s = (await call(w, 'GET', '/search?q=Zq')).d.filter((x: any) => x.kind == 'Meeting').length, on = [a, b, open].filter(x => l.includes(x)); assert.equal(on.length, s); return on }
  assert.deepEqual(await see('mem'), [open]); assert.deepEqual(await see('design'), [a, open]); assert.deepEqual(await see('tech'), [a, b, open]); assert.deepEqual(await see('pres'), [a, b, open])
  const m = (await call('mem', 'POST', '/money', { kind: 'budget', title: 'Pens', amount: 500, note: '', receipt: '', team: 'design', event_id: null })).d; assert.equal((await call('mem', 'PATCH', `/money/${m.id}`, { amount: 50000 })).s, 200)
  assert.equal((await call('exec', 'POST', `/money/${m.id}/decide`, { to: 'approved', decision: '', amount: 500 })).s, 409); assert.equal((await call('exec', 'POST', `/money/${m.id}/decide`, { to: 'approved', decision: '', amount: 50000 })).s, 200)
  assert.equal((await call('vol', 'PATCH', '/settings', {})).s, 400)
})
test('safety: strangers can’t mail links in a name, or learn who registered', async () => {
  const e = await openEvent(20, { team_max: 4 }), go = (people: object[], team_name = 'T') => call(null, 'POST', `/public/events/${e.slug}/register`, { team_name, people, answers: {}, idem: randomUUID() })
  for (const name of ['You won https://evil.example/pay', 'evil.com', 'Ann\nBcc: x', 'www.evil.example', 'a\u202eb']) assert.equal((await go([{ name, email: 'v1@example.com' }])).s, 400, name)
  assert.equal((await go([{ name: 'Ann', email: 'v1@example.com' }], 'bit.ly/x')).s, 400)
  for (const [i, name] of ['S.Venkat', 'K. Aarthi', 'Mary-Ann D’Souza', 'வெங்கட்', 'Mohan.K.R'].entries()) assert.equal((await go([{ name, email: `real${i}@example.com` }])).s, 200, name)
  const r = await go([{ name: 'New', email: 'fresh@example.com' }, { name: 'Old', email: 'real1@example.com' }]); assert.equal(r.s, 409); assert.ok(!r.d.error.includes('@'))
})
test('safety: hidden page parts stay on the server, and the size limit counts what arrives', async () => {
  const e = await openEvent(5), block = (title: string, hidden: boolean) => ({ type: 'text', title, body: title, hidden, items: [] }); assert.equal((await call('pres', 'PATCH', `/events/${e.id}`, { page: { blocks: [block('SECRET PRIZE', true), block('Shown', false)] } })).s, 200)
  for (const p of ['/public/events', '/public/events/' + e.slug]) { const t = JSON.stringify((await call(null, 'GET', p)).d); assert.ok(t.includes('Shown')); assert.ok(!t.includes('SECRET'), p) }
  const big = new ReadableStream({ start(c) { for (let i = 0; i < 40; i++) c.enqueue(new TextEncoder().encode('x'.repeat(10_000))); c.close() } })
  const r = await app.request('/api/public/login', { method: 'POST', headers: { 'x-hwi': '1' }, body: big, duplex: 'half' } as any); assert.equal(r.status, 400); assert.match(((await r.json()) as any).error, /too much/)
})
test('safety: guessing from elsewhere can’t lock someone out, and IPv6 blocks count as one', async () => {
  let at = 'home'; const a = createApp(REAL ? perRequest : db, { site: 'http://test', setupKey: '', ip: () => at }), run = async (password: string) => { const f = async () => (await a.request('/api/public/login', { method: 'POST', headers: { 'x-hwi': '1', 'content-type': 'application/json' }, body: JSON.stringify({ email: 'tech@example.com', password }) })).status; return REAL ? withDb(REAL, f, () => {}) : f() }
  assert.equal(await run(PW), 200); for (let i = 0; i < 48; i++) { at = 'bad' + Math.floor(i / 7); await run('b'.repeat(43)) }
  at = 'elsewhere'; assert.equal(await run(PW), 429, 'a new place waits'); at = 'home'; assert.equal(await run(PW), 200, 'home still works')
  assert.equal(network('2401:4900:1c2a:77::1'), network('2401:4900:1c2a:77:aaaa:bbbb:cccc:dddd')); assert.notEqual(network('2401:4900:1c2a:78::1'), network('2401:4900:1c2a:77::1')); assert.equal(network('2401::1'), '2401:0:0:0'); assert.equal(network('10.0.0.7'), '10.0.0.7')
})

// ---------- a full hall
test('a hall of 500 on one Wi-Fi can all open their tickets, and guessing codes from there is still stopped', async () => {
  const e = await openEvent(5), k = (await call(null, 'POST', `/public/events/${e.slug}/register`, { team_name: '', people: [{ name: 'Hall', email: 'hall@example.com' }], answers: {}, idem: randomUUID() })).d.tickets[0].code
  const a = createApp(REAL ? perRequest : db, { site: 'http://test', setupKey: '', ip: () => 'hall-wifi' }), get = (p: string) => { const f = async () => (await a.request('/api/public' + p)).status; return REAL ? withDb(REAL, f, () => {}) : f() }
  for (let i = 0; i < 500; i++) for (const p of ['', '/day']) assert.equal(await get('/ticket/' + k + p), 200, `person ${i + 1}`)
  let s = 0; for (let i = 0; i < 121; i++) s = await get('/ticket/WRONG' + i); assert.equal(s, 429); assert.equal(await get('/ticket/' + k), 200, 'and the rest of the hall carries on')
})
test('a cancelled ticket is never let in, and one that’s in can’t be given back', async () => {
  const e = await openEvent(5), reg = async (n: string) => (await call(null, 'POST', `/public/events/${e.slug}/register`, { team_name: '', people: [{ name: n, email: n + '@example.com' }], answers: {}, idem: randomUUID() })).d.tickets[0].code
  for (let i = 0; i < 6; i++) { const k = await reg('race' + i), scan = () => call('pres', 'POST', `/events/${e.id}/checkin`, { code: k }), back = () => call(null, 'POST', `/public/ticket/${k}/cancel`, {}), [x, y] = await Promise.all(i % 2 ? [scan(), back()] : [back(), scan()].reverse() as any) as any
    const t = await db.one('select active,checked_in_at is not null came,(select count(*)::int from visits v where v.attendee_id=a.id) visits from attendees a where code=$1', [k]); assert.equal(t!.came, !!x.d.ok); assert.equal(t!.came && !t!.active, false); assert.equal(t!.visits, t!.came ? 1 : 0); assert.ok(x.d.ok || y.s == 200) }
})

test('free plan mode is on until the club turns on quick refreshing', async () => {
  const e = await openEvent(5), k = (await call(null, 'POST', `/public/events/${e.slug}/register`, { team_name: '', people: [{ name: 'Pace', email: 'pace@example.com' }], answers: {}, idem: randomUUID() })).d.tickets[0].code
  const fast = async () => [(await call('pres', 'GET', '/me')).d.fast, (await call(null, 'GET', `/public/ticket/${k}/day`)).d.fast, (await call(null, 'GET', '/public/live/' + e.slug)).d.fast]
  assert.deepEqual(await fast(), [false, false, false]); assert.equal((await call('mem', 'PATCH', '/settings', { fast: true })).s, 403)
  assert.equal((await call('pres', 'PATCH', '/settings', { fast: true })).s, 200); assert.deepEqual(await fast(), [true, true, true])
  assert.equal((await call('pres', 'PATCH', '/settings', { fast: false })).s, 200); assert.deepEqual(await fast(), [false, false, false])
  assert.equal((await call('mem', 'GET', `/events/${e.id}/door`)).s, 403); assert.equal((await call('pres', 'PUT', `/events/${e.id}/crew`, [{ user_id: ids.mem, job: 'Door' }])).s, 200)
  const d = await call('mem', 'GET', `/events/${e.id}/door`); assert.equal(d.s, 200, 'on the crew now'); assert.equal((await call('mem', 'GET', '/events/999999/door')).s, 404)
})

const must200 = async (...a: Parameters<typeof call>) => { const r = await call(...a); assert.equal(r.s, 200, `${a[1]} ${a[2]}: ${JSON.stringify(r.d)}`); return r.d }
const refused = async (s: number, ...a: Parameters<typeof call>) => { const r = await call(...a); assert.equal(r.s, s, `${a[1]} ${a[2]}: ${JSON.stringify(r.d)}`); return String(r.d.error) }
const signup = (slug: string, people: object[], x: object = {}) => call(null, 'POST', `/public/events/${slug}/register`, { team_name: '', people, answers: {}, idem: randomUUID(), ...x })
test('registration form: conditions, checks, an Other box, picks and places per choice', async () => {
  const qs = [{ label: 'College', type: 'choice', options: ['SIST', 'Other college'], required: true, other: true },
    { label: 'Which one', type: 'short', required: true, show_if: { q: 'College', is: 'Other college' }, min: 3, max: 40 },
    { label: 'Register number', type: 'short', required: true, pattern: '[0-9]{8}', pattern_msg: 'eight digits' },
    { label: 'Workshop', type: 'many', options: ['AI', 'Web'], required: true, max_picks: 1, limits: { AI: 1 } },
    { label: 'Age', type: 'number', required: false, min: 16, max: 30 }, { label: 'CV', type: 'file', required: false }]
  assert.match(await refused(400, 'pres', 'POST', '/events', { title: 'Bad', questions: [{ label: 'A', type: 'short', required: false, show_if: { q: 'B', is: '' } }, { label: 'B', type: 'short', required: false }] }), /comes before/)
  assert.match(await refused(400, 'pres', 'POST', '/events', { title: 'Bad', questions: [{ label: 'A', type: 'short', required: false, pattern: '([' }] }), /pattern/)
  const e = await openEvent(10, { questions: qs }), p = (name: string) => [{ name, email: name + '@example.com' }], A = { College: 'SIST', 'Register number': '12345678', Workshop: 'AI' }
  assert.match(await refused(400, null, 'POST', `/public/events/${e.slug}/register`, { team_name: '', people: p('a1'), answers: { ...A, 'Register number': '12' }, idem: randomUUID() }), /eight digits/)
  assert.match(await refused(400, null, 'POST', `/public/events/${e.slug}/register`, { team_name: '', people: p('a1'), answers: { ...A, College: 'Other college' }, idem: randomUUID() }), /Which one/, 'a question that shows has to be answered')
  assert.match(await refused(400, null, 'POST', `/public/events/${e.slug}/register`, { team_name: '', people: p('a1'), answers: { ...A, Workshop: 'AI\nWeb' }, idem: randomUUID() }), /at most 1/)
  assert.match(await refused(400, null, 'POST', `/public/events/${e.slug}/register`, { team_name: '', people: p('a1'), answers: { ...A, Age: '12' }, idem: randomUUID() }), /at least 16/)
  assert.match(await refused(400, null, 'POST', `/public/events/${e.slug}/register`, { team_name: '', people: p('a1'), answers: { ...A, CV: 'my cv' }, idem: randomUUID() }), /full link/)
  assert.equal((await signup(e.slug, p('a1'), { answers: { ...A, 'Which one': 'ignored', College: 'My own college' } })).s, 200, 'Other can be typed in')
  const kept = (await db.one(`select answers from entries where event_id=$1`, [e.id]))!.answers; assert.equal(kept.College, 'My own college'); assert.equal(kept['Which one'], undefined, 'a hidden question keeps nothing')
  assert.match(await refused(409, null, 'POST', `/public/events/${e.slug}/register`, { team_name: '', people: p('a2'), answers: A, idem: randomUUID() }), /“AI” is full/)
  assert.equal((await signup(e.slug, p('a2'), { answers: { ...A, Workshop: 'Web' } })).s, 200)
})
test('registration rules: invite code, email domains, phone, team name, and the waiting list the crew picks', async () => {
  const e = await openEvent(2, { team_min: 1, team_max: 3, reg: { code: 'Hack42', domains: ['sist.ac.in'], phone: 'required', team_name: 'optional', waitlist: 'off', labels: { phone: 'Mobile' } } }), pub = (await must200(null, 'GET', '/public/events/' + e.slug))
  assert.equal(pub.reg.code, true, 'the public page only knows there is a code'); assert.ok(!JSON.stringify(pub).includes('Hack42'))
  const me = (n: string, d = 'sist.ac.in', phone = '98765 43210') => ({ name: n, email: `${n}@${d}`, phone })
  assert.match(await refused(400, null, 'POST', `/public/events/${e.slug}/register`, { team_name: '', people: [me('b1')], answers: {}, idem: randomUUID() }), /invite code/)
  assert.match(await refused(400, null, 'POST', `/public/events/${e.slug}/register`, { team_name: '', people: [me('b1')], answers: {}, code: 'nope', idem: randomUUID() }), /isn’t right/)
  assert.match(await refused(400, null, 'POST', `/public/events/${e.slug}/register`, { team_name: '', people: [me('b1', 'gmail.com')], answers: {}, code: 'hack42', idem: randomUUID() }), /@sist\.ac\.in/)
  assert.match(await refused(400, null, 'POST', `/public/events/${e.slug}/register`, { team_name: '', people: [me('b1', 'cse.sist.ac.in', '')], answers: {}, code: 'hack42', idem: randomUUID() }), /Mobile/)
  assert.equal((await signup(e.slug, [me('b1', 'cse.sist.ac.in'), me('b2')], { code: 'HACK42' })).s, 200, 'no team name needed, subdomains count')
  assert.match(await refused(409, null, 'POST', `/public/events/${e.slug}/register`, { team_name: '', people: [me('b3')], answers: {}, code: 'hack42', idem: randomUUID() }), /full/, 'with no waiting list, full means closed')
  assert.equal((await db.one(`select phone from attendees where email='b1@cse.sist.ac.in'`))!.phone, '98765 43210')
  // the crew picks: everyone waits, nobody moves up on their own, and a yes sends the seat email
  const m = await openEvent(3, { reg: { waitlist: 'manual', emails: { review: { subject: 'Got it, {name}', body: 'We will look at it, {name}.' } } } })
  const r = await signup(m.slug, [{ name: 'Cy', email: 'cy@example.com' }]); assert.equal(r.d.status, 'waitlisted'); assert.equal(r.d.review, true)
  const sent = (await db.one(`select subject,body from outbox where email='cy@example.com' order by id desc limit 1`))!; assert.equal(sent.subject, 'Got it, Cy'); assert.match(sent.body, /We will look at it, Cy\.[\s\S]*\/t\//, 'the ticket link is added even if the crew left it out')
  const entry = (await must200('pres', 'GET', `/events/${m.id}/entries`))[0]; await must200('pres', 'POST', `/events/${m.id}/entries/${entry.id}/approve`)
  assert.equal((await must200('pres', 'GET', `/events/${m.id}/entries`))[0].status, 'confirmed'); assert.match((await db.one(`select subject from outbox where email='cy@example.com' order by id desc limit 1`))!.subject, /You’re in/)
  // a cap on teams, and on the waiting list
  const t = await openEvent(50, { team_min: 1, team_max: 2, reg: { teams_max: 1, waitlist_max: 2 } })
  assert.equal((await signup(t.slug, [{ name: 'd1', email: 'd1@example.com' }], { team_name: 'One' })).d.status, 'confirmed')
  assert.equal((await signup(t.slug, [{ name: 'd2', email: 'd2@example.com' }, { name: 'd3', email: 'd3@example.com' }], { team_name: 'Two' })).d.status, 'waitlisted', 'seats left, but no more teams')
  assert.match(await refused(409, null, 'POST', `/public/events/${t.slug}/register`, { team_name: 'Three', people: [{ name: 'd4', email: 'd4@example.com' }], answers: {}, idem: randomUUID() }), /waiting list/)
})
test('after registering: changing answers, a cancel deadline, reminders when the crew says, and writing to people by their answer', async () => {
  const e = await openEvent(10, { starts_at: soon(20), questions: [{ label: 'Food', type: 'choice', options: ['Veg', 'Non-veg'], required: true, per: 'person' }], remind: true, reg: { edit: true, cancel_hours: 24, remind_hours: 11 } })
  const r = await signup(e.slug, [{ name: 'Eve', email: 'eve@example.com', answers: { Food: 'Veg' } }]), k = r.d.tickets[0].code
  const t = await must200(null, 'GET', '/public/ticket/' + k); assert.equal(t.can_cancel, false, 'it starts in 20 hours and seats go back up to 24 hours before'); assert.equal(t.can_edit, true)
  assert.match(await refused(409, null, 'POST', `/public/ticket/${k}/cancel`), /this close/)
  await must200(null, 'PUT', `/public/ticket/${k}/answers`, { mine: { Food: 'Non-veg' }, ours: {}, phone: '' }); assert.equal((await must200(null, 'GET', `/public/ticket/${k}/answers`)).mine.Food, 'Non-veg')
  await signup(e.slug, [{ name: 'Fin', email: 'fin@example.com', answers: { Food: 'Veg' } }])
  const { remind } = await import('./mail.ts'), told = async () => (await db.one(`select count(*)::int n from outbox where subject=$1`, ['Coming up: ' + e.title]))!.n
  await remind(db, 'https://x'); assert.equal(await told(), 0, 'set to 11 hours before, so not yet at 20')
  await must200('pres', 'PATCH', '/events/' + e.id, { reg: { edit: true, cancel_hours: 24, remind_hours: 21 } }); await remind(db, 'https://x'); assert.equal(await told(), 2)
  await must200('pres', 'POST', `/events/${e.id}/message`, { to: 'seated', q: 'Food', is: 'Veg', subject: 'Your meal', body: '{name}, veg lunch is at 1.' })
  assert.deepEqual((await db.all(`select email,body from outbox where subject=$1`, [`${e.title}: Your meal`])).map(x => [x.email, x.body.split('\n')[0]]), [['fin@example.com', 'Fin, veg lunch is at 1.']])
  const csv = await (await app.request(`/api/events/${e.id}/export.csv?who=seated&cols=Name|Food`, { headers: { 'x-hwi': '1', cookie: jar.pres } })).text(); assert.equal(csv.replace('\ufeff', '').split('\r\n')[0], '"Name","Food"')
  assert.equal((await db.one(`update events set reg=reg||'{"finder":false}' where id=$1 returning id`, [e.id]))!.id, e.id)
})
test('outbox: scheduled, to many, templates, retry, copy and delete in bulk', async () => {
  const many = await must200('pres', 'POST', '/outbox/many', { people: [{ name: 'Gia', email: 'gia@example.com' }, { name: '', email: 'hal@example.com' }, { name: 'Gia', email: 'GIA@example.com' }], subject: 'Hi {name}', body: 'Hello {name}', send_at: soon(5) })
  assert.equal(many.added, 2, 'the same email once'); const l = await must200('pres', 'GET', '/outbox'), mine = l.filter((m: any) => ['gia@example.com', 'hal@example.com'].includes(m.email))
  assert.deepEqual(mine.map((m: any) => m.subject).sort(), ['Hi Gia', 'Hi there']); assert.ok(mine.every((m: any) => m.send_at))
  const ids = mine.map((m: any) => m.id); await must200('pres', 'POST', '/outbox/sent', { ids, sent: true }); await must200('pres', 'POST', '/outbox/copy', { ids })
  assert.equal((await db.one(`select count(*)::int n from outbox where email in('gia@example.com','hal@example.com') and status='waiting'`))!.n, 2)
  await db.all('update outbox set tries=5 where id=$1', [ids[0]]); await must200('pres', 'POST', '/outbox/retry', { ids: [ids[0]] }); assert.equal((await db.one('select tries,status from outbox where id=$1', [ids[0]]))!.status, 'waiting')
  await must200('pres', 'PUT', '/outbox/templates', [{ name: 'Thanks', subject: 'Thank you', body: 'For coming.' }]); assert.equal((await must200('pres', 'GET', '/outbox/templates'))[0].name, 'Thanks')
  assert.equal((await must200('pres', 'POST', '/outbox/delete', { ids })).deleted, 2)
})
