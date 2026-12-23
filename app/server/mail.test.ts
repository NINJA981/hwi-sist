import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createApp } from './app.ts'
import { type Db } from './db.ts'
import { openLocal } from './db-local.ts'
import { deliver, due, type Letter } from './mail.ts'

const PW = 'a'.repeat(43)
let db: Db, cookie = '', out: Letter[] = [], left = 100, down = false
const send = async (l: Letter[]) => { if (down) throw new Error('down'); const sent = l.filter(m => !m.email.startsWith('bad') && left-- > 0); out.push(...sent); left = Math.max(0, left); return { sent: sent.map(m => m.id), bad: l.filter(m => m.email.startsWith('bad')).map(m => m.id), left } }
const add = async (email: string, body = 'hello') => (await db.one(`insert into outbox(name,email,subject,body,kind) values('A',$1,'s',$2,'message') returning id`, [email, body]))!.id as number
const row = async (id: number) => (await db.one('select status,tries,claimed_at from outbox where id=$1', [id]))!
before(async () => { db = await openLocal(); await add('old@example.com') })
after(() => db.close())

test('switching email on leaves the old pile alone, and new messages go once', async () => {
  assert.equal((await deliver(db, send)).sent, 0)
  const id = await add('new@example.com'); await Promise.all([deliver(db, send), deliver(db, send)])
  assert.deepEqual(out.map(m => m.email), ['new@example.com']); assert.equal((await row(id)).status, 'sent'); assert.equal((await deliver(db, send)).sent, 0)
})
test('a bad address is kept and tried again later, at most five times', async () => {
  const id = await add('bad@example.com'); for (let i = 0; i < 8; i++) { await deliver(db, send); await db.all(`update outbox set claimed_at=claimed_at-interval '11 minutes' where id=$1`, [id]) }
  const r = await row(id); assert.equal(r.status, 'waiting'); assert.equal(r.tries, 5)
})
test('when the daily limit runs out or the service is down, nothing is lost', async () => {
  left = 1; const a = await add('a@example.com'), b = await add('b@example.com'); await deliver(db, send)
  assert.equal((await row(a)).status, 'sent'); const w = await row(b); assert.equal(w.status, 'waiting'); assert.equal(w.tries, 0); assert.equal(w.claimed_at, null)
  left = 100; down = true; await assert.rejects(deliver(db, send)); down = false; assert.equal((await row(b)).status, 'waiting')
  await db.all(`update outbox set claimed_at=now()-interval '11 minutes' where id=$1`, [b]); await deliver(db, send); assert.equal((await row(b)).status, 'sent')
})
test('sending from the Outbox needs a sign-in, and says so when email is off', async () => {
  const make = (s?: typeof send) => createApp(db, { site: 'http://test', setupKey: 'KEY', ip: () => 'test', send: s }), on = make(send), off = make()
  const call = (app: typeof on, path: string, body?: unknown) => app.request('/api' + path, { method: body ? 'POST' : 'GET', headers: { 'x-hwi': '1', 'content-type': 'application/json', cookie }, body: body && JSON.stringify(body) } as RequestInit)
  const id = await add('hand@example.com'); assert.equal((await call(on, '/outbox/send', { ids: [id] })).status, 401)
  cookie = (await call(on, '/public/setup', { key: 'KEY', name: 'P', email: 'p@example.com', password: PW })).headers.get('set-cookie')!.split(';')[0]
  assert.equal((await call(off, '/outbox/send', { ids: [id] })).status, 409); assert.equal((await (await call(off, '/me')).json() as any).email, false); assert.equal((await (await call(on, '/me')).json() as any).email, true)
  assert.equal((await (await call(on, '/outbox/send', { ids: [id] })).json() as any).sent, 1); assert.equal((await row(id)).status, 'sent')
  due(); await call(on, '/outbox', { name: 'B', email: 'b2@example.com', subject: 'x', body: 'y' }); assert.equal(due(), true); assert.equal(due(), false)
})
test('the Gmail script needs its key, stops at the limit, and never sends the same message twice', () => {
  const mails: any[] = [], cache = new Map<string, string>(); let quota = 2
  const doPost = new Function('PropertiesService', 'ContentService', 'LockService', 'CacheService', 'MailApp', readFileSync(new URL('../mail/Code.gs', import.meta.url), 'utf8') + ';return doPost')(
    { getScriptProperties: () => ({ getProperty: () => 'K' }) }, { MimeType: {}, createTextOutput: (t: string) => ({ setMimeType: () => JSON.parse(t) }) }, { getScriptLock: () => ({ tryLock: () => true, releaseLock() {} }) },
    { getScriptCache: () => ({ get: (k: string) => cache.get(k), put: (k: string, v: string) => cache.set(k, v) }) }, { getRemainingDailyQuota: () => quota, sendEmail: (m: any) => { if (m.to == 'bad') throw 1; quota--; mails.push(m) } })
  const go = (key: string, ...m: [number, string][]) => doPost({ postData: { contents: JSON.stringify({ key, messages: m.map(([id, email]) => ({ id, email, subject: 's', body: 'b' })) }) } })
  assert.deepEqual(go('wrong', [1, 'x']), { error: 'key' }); assert.deepEqual(go('K', [1, 'x'], [2, 'bad'], [3, 'y'], [4, 'z']), { sent: [1, 3], bad: [2], left: 0 }); assert.deepEqual(go('K', [1, 'x']).sent, [1]); assert.equal(mails.length, 2)
})
