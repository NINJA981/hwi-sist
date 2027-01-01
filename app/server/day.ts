// The day of an event and what comes after it: the big screen, help, projects, judging, finding a team, and each person's own page.
import type { Context, Hono } from 'hono'
import * as z from 'zod'
import { code, limited, network, sha, token } from './auth.ts'
import { Drive } from './content.ts'
import { mine } from './counter.ts'
import { dated, list, type Db, type Q, type Row } from './db.ts'
import { Email, Link, Name, R, S, When, body, can, dayMs, fail, insert, linky, log, mail, must, need, num, update, type C, type Env, type Opts } from './kit.ts'

const SKILLS = ['Frontend', 'Backend', 'Mobile', 'Design', 'AI and data', 'Hardware', 'Pitching', 'First timer'] as const
const TURNS = ['clock', 'schedule', 'notices', 'demos', 'projects', 'winners', 'sponsors', 'slides', 'join'] as const
const SCENES = ['auto', ...TURNS] as const
/** The parts of a project a team can be asked for, past its name and one line. */
export const ASKED = ['about', 'demo', 'repo', 'video', 'drive', 'tags', 'looking', 'contact'] as const
const Int = (min: number, max: number) => z.number().int().min(min, `At least ${min}.`).max(max, `At most ${max}.`)
const Slot = z.strictObject({ title: R(120), place: S(120), starts_at: When.refine(v => v, 'Each part needs a start time.'), ends_at: When, crew: z.boolean().optional() })
const Topic = z.strictObject({ name: R(40), urgent: z.boolean() })
const Live = z.strictObject({
  agenda: z.array(Slot).max(80), scene: z.enum(SCENES),
  timer: z.strictObject({ label: S(80), until: When.refine(v => v, 'Pick a time.'), big: z.boolean().optional(), tickets: z.boolean().optional() }).nullable(),
  wifi: z.strictObject({ name: S(80), pass: S(80), who: z.enum(['here', 'all']).optional(), screen: z.boolean().optional(), note: S(200).optional() }),
  help: z.boolean(), help_topics: z.array(Topic).min(1, 'Leave at least one kind of help.').max(8), help_intro: S(300), help_place: z.boolean(),
  submits: z.boolean(), submit_by: When, submit_from: When, submit_edit: z.boolean(), submit_note: S(500), fields: z.partialRecord(z.enum(ASKED), z.enum(['off', 'optional', 'required'])),
  rotate: z.strictObject({ scenes: z.array(z.enum(TURNS)).max(TURNS.length), secs: Int(4, 300), clock: z.boolean() }),
  look: z.strictObject({ theme: z.enum(['dark', 'light']), accent: z.union([z.literal(''), z.string().regex(/^#[0-9a-f]{6}$/i, 'Pick a colour.')]), size: Int(60, 160), rows: Int(3, 12), hurry: Int(0, 600),
    clock: z.boolean(), now: z.boolean(), people: z.boolean(), ticker: z.boolean(), qr_title: S(80), qr_under: S(200), qr_link: Link, end: S(120) }).partial(),
  slides: z.array(z.strictObject({ title: S(120), body: S(600) }).refine(s => s.title || s.body, 'Give each slide some words.')).max(20),
  notice: z.strictObject({ takeover: Int(0, 600), tickets: Int(0, 20) }).partial(),
}).partial()
/** What each setting is until the crew changes it. These are how the screen and tickets always worked. */
const ROTATE = { scenes: ['schedule', 'notices', 'winners', 'sponsors', 'slides', 'join'], secs: 12, clock: true }
const LOOK = { theme: 'dark', accent: '', size: 100, rows: 6, hurry: 60, clock: true, now: true, people: true, ticker: true, qr_title: 'Schedule and details', qr_under: 'Already in? Your ticket has the Wi-Fi, the timer and a button to ask for help.', qr_link: '', end: 'Thank you for coming.' }
const NOTICE = { takeover: 45, tickets: 5 }
export const TOPICS = [{ name: 'Tech help', urgent: false }, { name: 'Power or Wi-Fi', urgent: false }, { name: 'Food or water', urgent: false }, { name: 'Feeling unwell', urgent: true }, { name: 'Something else', urgent: false }]
const Notice = z.strictObject({ text: R(280), at: When.optional(), until: When.optional(), pin: z.boolean().optional(), screen: z.boolean().optional(), tickets: z.boolean().optional() })
/** An announcement is out once its time has come, and until it's taken off. */
const out = (n: Row, now = Date.now()) => +new Date(n.at) <= now && (!n.until || +new Date(n.until) > now)
const byTime = (l: Row[]) => [...l].sort((a, b) => +new Date(b.at) - +new Date(a.at))
const Judging = z.strictObject({ criteria: z.array(z.strictObject({ name: R(80), weight: z.number().int().min(1).max(5) })).min(1, 'Judges need at least one thing to score.').max(8), open: z.boolean() }).partial()
const Project = z.strictObject({ title: R(100), line: S(160), about: S(4000), demo: Link, repo: Link, video: Link, drive: Drive, tags: z.array(R(30)).max(8), looking: S(200), contact: S(120), publish: z.boolean() })
export const CRITERIA = [{ name: 'Does it work?', weight: 2 }, { name: 'Is the idea good?', weight: 1 }, { name: 'Is it well made?', weight: 1 }, { name: 'Did they explain it well?', weight: 1 }]

/** Winners show from the last place up, so the crew can reveal them one at a time. Written as a test on a project p and its event e. */
const SEEN = `(p.award_pos is not null and (select count(*) from projects w where w.event_id=p.event_id and w.award_pos>=p.award_pos)<=e.revealed)`
/** Winners first, but only once revealed: the order alone would give them away. */
const FIRST = `case when ${SEEN} then p.award_pos end nulls last`
/** What anyone may see of a project. The award stays hidden until it's revealed. */
const CARD = `p.id,p.title,p.line,p.about,p.demo,p.repo,p.video,p.drive,p.tags,p.looking,p.contact,n.team_name,case when ${SEEN} then p.award else '' end award,case when ${SEEN} then p.award_pos end award_pos`
const JOINED = `from projects p join entries n on n.id=p.entry_id and n.status<>'cancelled' join events e on e.id=p.event_id`
/** Can teams still hand in or change their project? */
const taking = (e: Row) => !!e.live.submits && ['open', 'live'].includes(e.status) && (!e.live.submit_from || Date.now() >= +new Date(e.live.submit_from)) && (!e.live.submit_by || Date.now() < +new Date(e.live.submit_by))
const WON = (id: string) => `select p.id,p.title,n.team_name,p.award,p.award_pos ${JOINED} where p.event_id=${id} and ${SEEN} order by p.award_pos`
const winners = (q: Q, id: number) => q.all(WON('$1'), [id])

/** What the big screen needs besides the event itself, as one column to add to a question where the event is called z. */
const DAY = `json_build_object('fast',coalesce((select value from settings where key='fast'),'false'::jsonb),'arrived',(select count(distinct attendee_id)::int from visits where event_id=z.id),'projects',(select count(*)::int ${JOINED} where p.event_id=z.id),'winners',${list(WON('z.id'))},
  'up',${list(`select p.id,p.title,n.team_name from jsonb_array_elements_text(coalesce(z.live->'demo'->'order','[]'::jsonb)) with ordinality o(id,at) join projects p on p.id=o.id::int join entries n on n.id=p.entry_id and n.status<>'cancelled' where o.at>(z.live->'demo'->>'i')::int and o.at<=(z.live->'demo'->>'i')::int+3 order by o.at`)}) day_`
/** The day as the big screen and every ticket see it. The Wi-Fi password is only in here if the crew put it on the big screen, because this needs no sign-in.
 * Parts only the crew should see, and announcements whose time hasn't come, stay out too. */
function screen(e: Row, { up, ...rest }: Row) {
  const l = e.live, d = l.demo
  return {
    now: new Date(), slug: e.slug, title: e.title, status: e.status, starts_at: e.starts_at, ends_at: e.ends_at, place: e.place,
    agenda: (l.agenda ?? []).filter((s: Row) => !s.crew), notices: byTime((l.notices ?? []).filter((n: Row) => out(n))), scene: l.scene ?? 'auto', timer: l.timer ?? null,
    help: l.help !== false, help_topics: l.help_topics ?? TOPICS, help_intro: l.help_intro ?? '', help_place: l.help_place !== false,
    submits: !!l.submits, submit_by: l.submit_by ?? null, submit_from: l.submit_from ?? null, submit_edit: l.submit_edit !== false, submit_note: l.submit_note ?? '', fields: l.fields ?? {}, taking: taking(e),
    rotate: { ...ROTATE, ...l.rotate }, look: { ...LOOK, ...l.look }, slides: l.slides ?? [], notice: { ...NOTICE, ...l.notice },
    shown_wifi: l.wifi?.screen && l.wifi.name ? { name: l.wifi.name, pass: l.wifi.pass } : null,
    demo: d ? { until: d.until, paused: d.paused ?? null, hurry: d.hurry ?? 30, next: d.next !== false, at: d.i + 1, of: d.order.length, left: Math.max(0, d.order.length - d.i - 1), up } : null,
    sponsors: (e.page?.blocks ?? []).filter((b: Row) => b.type == 'sponsors' && !b.hidden).flatMap((b: Row) => b.items).filter((x: Row) => x.title || x.image).map((x: Row) => ({ title: x.title ?? '', image: x.image ?? '' })),
    ...rest,
  }
}

export type Tools = { opens: <T>(c: Context, k: string, get: () => Promise<T>) => Promise<T>; slow: (c: Context, k: string, n: number) => Promise<void>; calm: (c: Context, k: string, n: number) => void; human: (c: Context) => Promise<void> }
export function publicDay(pub: Hono<Env>, db: Db, o: Opts, { slow, calm, human, opens }: Tools) {
  // ---------- the big screen
  pub.get('/live/:slug', async c => { calm(c, 'live', 4000); const e = need(await db.one(`select z.*,${DAY} from events z where slug=$1 and status in('approved','open','live','done')`, [c.req.param('slug')]), 'That event'); return c.json(screen(e, e.day_)) })

  // ---------- from a ticket
  const HELD = `select a.id aid,a.name person,a.checked_in_at,a.entry_id,n.team_name,e.* from attendees a join entries n on n.id=a.entry_id join events e on e.id=a.event_id where a.code=$1 and a.active and n.status='confirmed'`
  const holder = async (q: Q, k: string) => need(await q.one(HELD, [k.toUpperCase()]), 'That ticket')
  pub.get('/ticket/:k/day', async c => {
    const t = await opens(c, 'day', async () => need(await db.one(`with z as (${HELD}) select z.*,${DAY},${mine('z.id', 'z.aid')} items_,
      ${list('select name,checked_in_at is not null here from attendees where entry_id=z.entry_id and active order by id')} team_,
      ${list('select d.id,d.body,d.place,d.status,d.created_at,u.name helper from desk d left join users u on u.id=d.taken_by where d.attendee_id=z.aid order by d.id desc limit 5')} asks_,
      ${list('select title,line,about,demo,repo,video,drive,tags,looking,contact,publish,updated_at from projects where entry_id=z.entry_id')} project_ from z`, [c.req.param('k').toUpperCase()]), 'That ticket')), here = !!t.checked_in_at
    return c.json({
      ...screen(t, t.day_), here, wifi: (here || t.live.wifi?.who == 'all') && t.status == 'live' && t.live.wifi?.name ? { name: t.live.wifi.name, pass: t.live.wifi.pass, note: t.live.wifi.note ?? '' } : null,
      items: t.items_, team: t.team_, asks: dated(t.asks_, 'created_at'), project: dated(t.project_, 'updated_at')[0] ?? null,
    })
  })
  pub.post('/ticket/:k/help', async c => {
    await slow(c, 'help', 120); const b = await body(c, z.strictObject({ topic: R(40), body: S(500), place: S(100) }))
    await db.tx(async q => {
      const t = await holder(q, c.req.param('k')); await q.one('select 1 from attendees where id=$1 for update', [t.aid])
      if (t.status != 'live' || t.live.help === false) fail(409, 'Asking from your ticket works while the event is on. Find someone from the crew.')
      if (!t.checked_in_at) fail(409, 'Check in at the door first.')
      const k: Row = (t.live.help_topics ?? TOPICS).find((x: Row) => x.name == b.topic) ?? fail(400, 'Pick one of the kinds of help.')
      if (!b.place && t.live.help_place !== false) fail(400, 'Say where you are.')
      if (await q.one(`select 1 from desk where attendee_id=$1 and status='open'`, [t.aid])) fail(409, 'You’ve already asked. Someone is on the way.')
      await insert(q, 'desk', { event_id: t.id, attendee_id: t.aid, kind: k.urgent ? 'incident' : 'help', body: b.topic + (b.body ? ': ' + b.body : ''), place: b.place })
    })
    return c.json({ ok: true })
  })
  pub.post('/ticket/:k/help/:d/close', async c => { const t = await holder(db, c.req.param('k')); need(await db.one(`update desk set status='closed',closed_at=now() where id=$1 and attendee_id=$2 returning id`, [num(c, 'd'), t.aid])); return c.json({ ok: true }) })
  pub.put('/ticket/:k/project', async c => {
    await slow(c, 'proj', 120); const b = await body(c, Project)
    await db.tx(async q => {
      const t = await holder(q, c.req.param('k')); await q.one('select 1 from entries where id=$1 for update', [t.entry_id])
      if (!taking(t)) fail(409, t.live.submit_by && Date.now() >= +new Date(t.live.submit_by) ? 'Time’s up. Projects are locked now.' : 'Projects aren’t open yet.')
      const p = await q.one('select * from projects where entry_id=$1', [t.entry_id]), f: Row = t.live.fields ?? {}
      if (p && t.live.submit_edit === false) fail(409, 'It’s handed in, and the crew said projects can’t change after that. Talk to them.')
      // what the crew didn't ask for isn't kept, and what they need can't be left empty
      for (const k of ASKED) { if (f[k] == 'off') (b as Row)[k] = k == 'tags' ? [] : ''; else if (f[k] == 'required' && !String(b[k] ?? '').trim()) fail(400, 'Fill in everything the crew asked for.') }
      // the crew said yes to what they saw, so changed words or links wait for another look
      const same = p && (['title', 'line', 'about', 'demo', 'repo', 'video', 'drive', 'looking', 'contact'] as const).every(k => p[k] == b[k]) && String(p.tags) == String(b.tags)
      if (p) await update(q, 'projects', p.id, { ...b, ...(same ? {} : { shown: false }), updated_at: new Date() }); else await insert(q, 'projects', { ...b, event_id: t.id, entry_id: t.entry_id })
    })
    return c.json({ ok: true })
  })

  // ---------- after the event
  pub.get('/projects', async c => c.json(await db.all(`select ${CARD},e.title event,e.slug,e.starts_at ${JOINED} where p.publish and p.shown and e.status in('live','done') order by e.starts_at desc,${FIRST},p.title limit 500`)))
  pub.get('/past', async c => c.json(await db.all(`select e.slug,e.title,e.summary,e.starts_at,e.place,(select count(distinct v.attendee_id)::int from visits v where v.event_id=e.id) came,(select count(*)::int ${JOINED.replace('join events e on e.id=p.event_id', '')} where p.event_id=e.id) projects from events e where e.status='done' order by e.starts_at desc limit 200`)))
  pub.get('/events/:slug/after', async c => {
    const e = need(await db.one(`select id from events where slug=$1 and status='done'`, [c.req.param('slug')]), 'That event')
    return c.json({ ...await db.one(`select (select count(distinct attendee_id)::int from visits where event_id=$1) came,(select count(*)::int from entries where event_id=$1 and status='confirmed' and team_name<>'') teams,(select count(*)::int ${JOINED} where p.event_id=$1) built`, [e.id]),
      winners: await winners(db, e.id), projects: await db.all(`select ${CARD} ${JOINED} where p.event_id=$1 and p.publish and p.shown order by ${FIRST},p.title`, [e.id]) })
  })

  // ---------- judges, each from their own link
  const judge = async (q: Q, k: string) => need(await q.one('select j.id jid,j.name judge,e.* from judges j join events e on e.id=j.event_id where j.code=$1', [k.toUpperCase()]), 'That judging link')
  pub.get('/judge/:k', async c => {
    await slow(c, 'jd', 300); const j = await judge(db, c.req.param('k'))
    return c.json({ judge: j.judge, title: j.title, open: !!j.judging.open, criteria: j.judging.criteria ?? CRITERIA, list: await db.all(`select p.id,p.title,p.line,p.about,p.demo,p.repo,p.video,p.drive,p.tags,n.team_name,s.scores,s.note,s.skip ${JOINED} left join scores s on s.project_id=p.id and s.judge_id=$2 where p.event_id=$1 order by p.id`, [j.id, j.jid]) })
  })
  pub.put('/judge/:k/:p', async c => {
    await slow(c, 'js', 300); const b = await body(c, z.strictObject({ scores: z.array(z.number().int().min(1).max(10)).max(8), note: S(1000), skip: z.boolean() }))
    await db.tx(async q => {
      const j = await judge(q, c.req.param('k')), e = need(await q.one('select judging from events where id=$1 for share', [j.id]))
      if (!e.judging.open) fail(409, 'Judging is closed right now.')
      need(await q.one('select 1 from projects where id=$1 and event_id=$2', [num(c, 'p'), j.id]), 'That project')
      if (!b.skip && b.scores.length != (e.judging.criteria ?? CRITERIA).length) fail(400, 'Score every line first.')
      await q.all('insert into scores(judge_id,project_id,scores,note,skip) values($1,$2,$3,$4,$5) on conflict(judge_id,project_id) do update set scores=$3,note=$4,skip=$5,updated_at=now()', [j.jid, num(c, 'p'), JSON.stringify(b.skip ? [] : b.scores), b.note, b.skip])
    })
    return c.json({ ok: true })
  })

  // ---------- finding a team
  const matching = async (slug: string) => need(await db.one(`select id,title,slug from events where slug=$1 and status='open' and team_max>1 and coalesce((reg->>'finder')::boolean,true)`, [slug]), 'Team finding for that event')
  pub.get('/events/:slug/seekers', async c => { const e = await matching(c.req.param('slug')); return c.json(await db.all('select id,kind,name,skills,needs,about from seekers where event_id=$1 and ok order by id desc limit 300', [e.id])) })
  pub.post('/events/:slug/seekers', async c => {
    await slow(c, 'seek', 60); await human(c); const e = await matching(c.req.param('slug'))
    const b = await body(c, z.strictObject({ kind: z.enum(['person', 'team']), name: Name(80), email: Email, skills: z.array(z.enum(SKILLS)).max(8), needs: z.array(z.enum(SKILLS)).max(8), about: S(300) }))
    const had = await db.one('select name,code from seekers where event_id=$1 and lower(email)=$2', [e.id, b.email]), k = had?.code ?? code(16), ok = !o.send
    // with email on, a second try looks just like a first one on screen, and the link goes to the address again
    if (had && ok) fail(409, 'There’s already a card from this email. Open your link to change it.')
    if (had && await limited(db, `card:${e.id}:${b.email}`, 1, '1 day')) return c.json({ ok, code: null })
    if (!had) await insert(db, 'seekers', { ...b, event_id: e.id, code: k, ok }); else b.name = had.name
    await mail(db, { name: b.name, email: b.email, kind: 'event', subject: `Your card for ${e.title}`, body: `Hi ${b.name},\n\nThis is your private link for finding a team at ${e.title}. Open it to put your card up, see who fits, or take it down:\n\n${o.site}/find/${k}\n\nIf this wasn’t you, ignore this message and nothing will be shown.` })
    // without email there's no way to check the address, so the link is handed over here instead
    return c.json({ ok, code: ok ? k : null })
  })
  const card = async (k: string) => need(await db.one(`select s.*,e.title,e.slug,e.status,e.team_min,e.team_max from seekers s join events e on e.id=s.event_id where s.code=$1`, [k.toUpperCase()]), 'That card')
  pub.get('/seek/:k', async c => {
    await slow(c, 'sk', 120); const { id, event_id, email, code: _, hellos, created_at, ...s } = await card(c.req.param('k'))
    return c.json({ ...s, others: s.status == 'open' ? await db.all('select id,kind,name,skills,needs,about from seekers where event_id=$1 and ok and id<>$2 order by id desc limit 300', [event_id, id]) : [] })
  })
  pub.patch('/seek/:k', async c => { await slow(c, 'sk', 120); const s = await card(c.req.param('k')), b = await body(c, z.strictObject({ ok: z.boolean(), skills: z.array(z.enum(SKILLS)).max(8), needs: z.array(z.enum(SKILLS)).max(8), about: S(300) }).partial()); await update(db, 'seekers', s.id, b); return c.json({ ok: true }) })
  pub.delete('/seek/:k', async c => { const s = await card(c.req.param('k')); await db.all('delete from seekers where id=$1', [s.id]); return c.json({ ok: true }) })
  pub.post('/seekers/:id/hello', async c => {
    await slow(c, 'hello', 20); await human(c)
    const b = await body(c, z.strictObject({ name: Name(80), email: Email, message: R(500) })); if (linky(b.message)) fail(400, 'Leave links out of the message. You can swap those once you’re talking.')
    // these go to strangers from the club's own address, so one person can only send a few a day
    if (await limited(db, 'hi:' + b.email, 10, '1 day') || await limited(db, 'hi@' + network(o.ip(c)), 60, '1 day')) fail(429, 'That’s a lot of messages for one day. Try again tomorrow.')
    await db.tx(async q => {
      // each card can get a limited number of messages, because every one uses up the club's daily email
      const s = need(await q.one(`update seekers s set hellos=hellos+1 from events e where s.id=$1 and s.ok and e.id=s.event_id and e.status='open' returning s.name,s.email,s.hellos,e.title`, [num(c)]), 'That card'); if (s.hellos > 25) fail(409, 'This card has had a lot of messages already. Try someone else.')
      await mail(q, { name: s.name, email: s.email, kind: 'event', subject: `${b.name} wants to team up for ${s.title}`, body: `Hi ${s.name},\n\n${b.name} saw your card for ${s.title} and wrote:\n\n${b.message}\n\nReply to them at ${b.email}. We haven’t checked who they are, so meet in the open first.\n\nFound your team? Open the private link we sent you first and take your card down.` })
    }); return c.json({ ok: true })
  })

  // ---------- someone's own page
  pub.post('/my', async c => {
    await slow(c, 'my', 30); await human(c); const { email } = await body(c, z.strictObject({ email: Email })), who = await db.one(`select name from attendees where lower(email)=$1 and active union all select name from users where lower(email)=$1 and active limit 1`, [email])
    let link: string | undefined
    if (who && !(await limited(db, 'my:' + email, 1)) && (o.demo || !await db.one(`select 1 from passes where email=$1 and created_at>now()-interval '10 minutes'`, [email]))) {
      const t = token(); await db.all('delete from passes where expires_at<now()'); await db.all(`insert into passes(token,email,expires_at) values($1,$2,now()+interval '60 days')`, [sha(t), email]); link = `${o.site}/my/${t}`
      await mail(db, { name: who.name, email, kind: 'event', subject: 'Your HWI page', body: `Hi ${who.name},\n\nHere’s your own HWI page, with your stamps, tickets and certificates:\n\n${link}\n\nIt works for 60 days. Keep it to yourself: anyone with the link can open it.` })
    }
    // the answer is the same whether or not we know the email, so nobody can use this to look people up
    return c.json({ ok: true, ...(o.demo && link ? { link } : {}) })
  })
  pub.get('/my/:t', async c => {
    const p = await opens(c, 'mp', async () => (await db.one('select email from passes where token=$1 and expires_at>now()', [sha(c.req.param('t'))])) ?? fail(404, 'This link has run out. Ask for a new one.'))
    const went = await db.all(`select e.id,e.title,e.slug,e.starts_at,e.status,a.name,a.code ticket,n.team_name,n.status seat,a.checked_in_at is not null came,(select count(*)::int-1 from attendees m where m.entry_id=n.id and m.active) mates,
      case when p.id is not null then json_build_object('title',p.title,'award',case when ${SEEN} then p.award else '' end) end project,
      (select coalesce(json_agg(json_build_object('code',x.code,'kind',x.kind,'note',x.note) order by x.kind),'[]') from certificates x where x.attendee_id=a.id and not x.revoked and (x.kind<>'winner' or p.award_pos is null or ${SEEN})) certificates
      from attendees a join entries n on n.id=a.entry_id join events e on e.id=a.event_id left join projects p on p.entry_id=n.id where lower(a.email)=$1 and a.active and e.status<>'cancelled' order by e.starts_at desc nulls last`, [p.email])
    const crewed = await db.all(`select e.id,e.title,e.slug,e.starts_at,e.status,k.job,(select coalesce(json_agg(json_build_object('code',x.code,'kind',x.kind,'note',x.note)),'[]') from certificates x where x.event_id=e.id and x.user_id=u.id and not x.revoked) certificates from users u join event_crew k on k.user_id=u.id join events e on e.id=k.event_id where lower(u.email)=$1 and u.active and e.status in('live','done') order by e.starts_at desc`, [p.email])
    return c.json({ now: new Date(), name: went[0]?.name ?? (await db.one('select name from users where lower(email)=$1', [p.email]))?.name ?? '', went, crewed })
  })
}

type Gate = (c: C) => Promise<Row>
export function crewDay(api: Hono<Env>, db: Db, o: Opts, door: Gate, boss: Gate) {
  // ---------- running the day. Anyone on the event's crew can use these, because whoever is free has to be able to.
  const change = (c: C, e: Row, f: (l: Row) => Row | Promise<Row>, said?: string) => db.tx(async q => {
    const l = (await q.one('select live from events where id=$1 for update', [e.id]))!.live, n = { ...l, ...await f(l) }
    await q.all('update events set live=$2 where id=$1', [e.id, JSON.stringify(n)]); if (said) await log(q, c.var.u, `${said} at “${e.title}”`, 'event', e.id); return c.json(n)
  })
  api.get('/events/:id/live', async c => {
    const e = await door(c), r = (await db.one(`select ${DAY},(select count(*)::int ${JOINED} where p.event_id=z.id and p.award_pos is not null) awards,${list(`select p.id,p.title,n.team_name ${JOINED} where p.event_id=z.id order by p.id`)} teams from events z where z.id=$1`, [e.id]))!
    // the crew sees everything: their own parts of the day, announcements still waiting or already taken off, and every project for the demo order
    return c.json({ ...screen(e, r.day_), agenda: e.live.agenda ?? [], notices: byTime(e.live.notices ?? []), wifi: { name: '', pass: '', who: 'here', screen: false, note: '', ...e.live.wifi }, revealed: e.revealed, awards: r.awards, teams: r.teams, demo_order: e.live.demo?.order ?? [] })
  })
  api.patch('/events/:id/live', async c => {
    const e = await door(c), b = await body(c, Live)
    if (b.agenda) { b.agenda.sort((x, y) => +new Date(x.starts_at!) - +new Date(y.starts_at!)); for (const s of b.agenda) if (s.ends_at && +new Date(s.ends_at) <= +new Date(s.starts_at!)) fail(400, `“${s.title}” has to end after it starts.`) }
    return change(c, e, () => b, 'Changed the live screen')
  })
  // running late: everything that hasn't started moves, and so does the end of what's on now
  api.post('/events/:id/live/shift', async c => {
    const e = await door(c), { mins, stretch } = await body(c, z.strictObject({ mins: z.number().int().min(-240).max(720).refine(n => n, 'Pick how long.'), stretch: z.boolean().default(true) })), now = Date.now(), move = (v: string) => new Date(Math.max(+new Date(v) + mins * 6e4, 0)).toISOString()
    // with stretch off, what's on now keeps its end and only what hasn't started moves
    return change(c, e, l => ({ agenda: (l.agenda ?? []).map((s: Row) => +new Date(s.starts_at) > now ? { ...s, starts_at: move(s.starts_at), ends_at: s.ends_at && move(s.ends_at) } : stretch && s.ends_at && +new Date(s.ends_at) > now && +new Date(s.ends_at) + mins * 6e4 > +new Date(s.starts_at) ? { ...s, ends_at: move(s.ends_at) } : s) }), `Moved the schedule by ${mins} minutes`)
  })
  const said = (b: Row, at = new Date().toISOString()) => {
    if (b.until && +new Date(b.until) <= +new Date(b.at || at)) fail(400, 'It has to come off after it goes up.')
    return { text: b.text, at: b.at || at, until: b.until ?? null, pin: !!b.pin, screen: b.screen !== false, tickets: b.tickets !== false }
  }
  api.post('/events/:id/live/notice', async c => { const e = await door(c), b = await body(c, Notice); if (b.screen === false && b.tickets === false) fail(400, 'Put it on the big screen, the tickets, or both.'); return change(c, e, l => ({ notices: byTime([{ id: code(8), ...said(b) }, ...(l.notices ?? [])]).slice(0, 30) }), b.at && +new Date(b.at) > Date.now() ? 'Scheduled an announcement' : 'Announced something') })
  api.patch('/events/:id/live/notice/:n', async c => {
    const e = await door(c), b = await body(c, Notice.partial())
    return change(c, e, l => { const o = (l.notices ?? []).find((x: Row) => x.id == c.req.param('n')) ?? fail(404, 'That announcement is gone.'), n = { ...o, ...said({ ...o, ...b }, o.at) }
      if (!n.screen && !n.tickets) fail(400, 'Put it on the big screen, the tickets, or both.')
      return { notices: byTime((l.notices ?? []).map((x: Row) => x.id == o.id ? n : x)) } })
  })
  api.delete('/events/:id/live/notice/:n', async c => { const e = await door(c); return change(c, e, l => ({ notices: (l.notices ?? []).filter((x: Row) => x.id != c.req.param('n')) })) })
  api.post('/events/:id/live/demo', async c => {
    const e = await door(c), b = await body(c, z.strictObject({ do: z.enum(['start', 'next', 'back', 'again', 'stop', 'pause', 'resume', 'more', 'go', 'set']), secs: Int(10, 3600).default(180), how: z.enum(['random', 'first', 'title', 'given']).default('random'),
      order: z.array(z.number().int()).max(500).optional(), add: Int(-600, 600).optional(), to: Int(0, 500).optional(), hurry: Int(0, 600).optional(), next: z.boolean().optional() }))
    const until = (ms: number) => new Date(Date.now() + ms).toISOString()
    if (b.do == 'stop') return change(c, e, l => ({ demo: null, scene: l.scene == 'demos' ? 'auto' : l.scene }))
    if (b.do == 'start') {
      // a fair order by default: shuffled once, then kept. Or first handed in first, by name, or the crew's own order.
      const all = (await db.all(`select p.id ${JOINED} where p.event_id=$1 order by ${b.how == 'random' ? 'random()' : b.how == 'title' ? 'lower(p.title),p.id' : 'p.id'}`, [e.id])).map(p => p.id as number)
      const ids = b.how == 'given' ? [...new Set(b.order ?? [])].filter(id => all.includes(id)) : all; if (!ids.length) fail(409, b.how == 'given' ? 'Pick at least one team.' : 'No team has a project yet.')
      return change(c, e, () => ({ demo: { order: ids, i: 0, secs: b.secs, hurry: b.hurry ?? 30, next: b.next !== false, until: until(b.secs * 1e3) }, scene: 'demos' }), 'Started the demos')
    }
    return change(c, e, l => {
      const d = l.demo ?? fail(409, 'The demos haven’t started.'), left = d.paused ?? Math.max(0, +new Date(d.until) - Date.now())
      if (b.do == 'pause') return { demo: { ...d, paused: left } }
      if (b.do == 'resume') return { demo: { ...d, paused: null, until: until(left) } }
      if (b.do == 'more') { const n = Math.max(0, left + (b.add ?? 60) * 1e3); return { demo: d.paused != null ? { ...d, paused: n } : { ...d, until: until(n) } } }
      if (b.do == 'set') return { demo: { ...d, ...(b.hurry != null && { hurry: b.hurry }), ...(b.next != null && { next: b.next }) } }
      const i = b.do == 'go' ? Math.min(b.to ?? 0, d.order.length - 1) : d.i + (b.do == 'next' ? 1 : b.do == 'back' ? -1 : 0)
      return i >= d.order.length ? { demo: null, scene: 'auto' } : { demo: { ...d, i: Math.max(0, i), paused: null, until: until(d.secs * 1e3) } }
    })
  })
  api.post('/events/:id/desk/:d/take', async c => { const e = await door(c); need(await db.one(`update desk set taken_by=$3 where id=$1 and event_id=$2 and status='open' returning id`, [num(c, 'd'), e.id, c.var.u.id])); return c.json({ ok: true }) })
  api.post('/events/:id/reveal', async c => { const e = await boss(c), { n } = await body(c, z.strictObject({ n: z.number().int().min(0).max(50) })); await db.all('update events set revealed=$2 where id=$1', [e.id, n]); return c.json({ ok: true }) })

  // ---------- projects and judging
  const results = async (q: Q, e: Row) => {
    const w: number[] = (e.judging.criteria ?? CRITERIA).map((x: Row) => x.weight), full = w.reduce((a, b) => a + b, 0) * 10
    const list = await q.all(`select p.*,n.team_name,(select count(*)::int from attendees a where a.entry_id=n.id and a.active) people ${JOINED} where p.event_id=$1 order by p.id`, [e.id]), given = await q.all('select s.*,j.name from scores s join judges j on j.id=s.judge_id where j.event_id=$1 order by j.id', [e.id])
    return list.map(p => {
      const s = given.filter(x => x.project_id == p.id && !x.skip).map(x => ({ judge: x.name, scores: x.scores, note: x.note, total: Math.round(x.scores.reduce((a: number, v: number, i: number) => a + v * (w[i] ?? 0), 0) / full * 1000) / 10 }))
      return { ...p, given: s, score: s.length ? Math.round(s.reduce((a, x) => a + x.total, 0) / s.length * 10) / 10 : null }
    }).sort((a, b) => (b.score ?? -1) - (a.score ?? -1) || a.id - b.id)
  }
  api.get('/events/:id/judging', async c => {
    const e = await boss(c); return c.json({ criteria: e.judging.criteria ?? CRITERIA, open: !!e.judging.open, revealed: e.revealed, projects: await results(db, e),
      judges: (await db.all('select j.id,j.name,j.code,(select count(*)::int from scores s where s.judge_id=j.id) done from judges j where event_id=$1 order by j.id', [e.id])).map(j => ({ ...j, link: `${o.site}/judge/${j.code}` })) })
  })
  api.patch('/events/:id/judging', async c => {
    const e = await boss(c), b = await body(c, Judging)
    await db.tx(async q => {
      const j = (await q.one('select judging from events where id=$1 for update', [e.id]))!.judging
      // changing what's scored would quietly change what earlier scores mean
      if (b.criteria && JSON.stringify(b.criteria) != JSON.stringify(j.criteria ?? CRITERIA) && await q.one('select 1 from scores s join judges d on d.id=s.judge_id where d.event_id=$1', [e.id])) fail(409, 'Judges have already scored with these. Clear the scores first.')
      await q.all('update events set judging=$2 where id=$1', [e.id, JSON.stringify({ ...j, ...b })]); await log(q, c.var.u, b.open === undefined ? `Changed the judging for “${e.title}”` : `${b.open ? 'Opened' : 'Closed'} judging for “${e.title}”`, 'event', e.id)
    }); return c.json({ ok: true })
  })
  api.delete('/events/:id/judging/scores', async c => { const e = await boss(c); must(c.var.u, 'delete'); await db.all('delete from scores where judge_id in(select id from judges where event_id=$1)', [e.id]); await log(db, c.var.u, `Cleared the scores for “${e.title}”`, 'event', e.id); return c.json({ ok: true }) })
  api.post('/events/:id/judges', async c => { const e = await boss(c), b = await body(c, z.strictObject({ name: R(80) })); await insert(db, 'judges', { event_id: e.id, name: b.name, code: code(16) }); await log(db, c.var.u, `Added ${b.name} as a judge for “${e.title}”`, 'event', e.id); return c.json({ ok: true }) })
  api.delete('/events/:id/judges/:j', async c => { const e = await boss(c), j = need(await db.one('delete from judges where id=$1 and event_id=$2 returning name', [num(c, 'j'), e.id]), 'That judge'); await log(db, c.var.u, `Removed ${j.name} as a judge for “${e.title}”`, 'event', e.id); return c.json({ ok: true }) })
  /** For events where teams pitch without handing anything in: every team that came gets a line to be scored on. */
  api.post('/events/:id/projects/fill', async c => { const e = await boss(c); return c.json({ added: (await db.all(`insert into projects(event_id,entry_id,title) select n.event_id,n.id,coalesce(nullif(n.team_name,''),(select a.name from attendees a where a.entry_id=n.id and a.active order by a.id limit 1),'Team '||n.id) from entries n where n.event_id=$1 and n.status='confirmed' and exists(select 1 from attendees a where a.entry_id=n.id and a.active and a.checked_in_at is not null) on conflict do nothing returning id`, [e.id])).length }) })
  api.patch('/events/:id/projects/:p', async c => {
    const e = await boss(c), b = await body(c, Project.extend({ shown: z.boolean() }).omit({ publish: true }).partial()), p = need(await db.one('select * from projects where id=$1 and event_id=$2', [num(c, 'p'), e.id]), 'That project')
    if (b.shown && !p.publish) fail(409, 'This team hasn’t agreed to be shown. They can tick that on their ticket while projects are open.')
    await update(db, 'projects', p.id, b); return c.json({ ok: true })
  })
  api.post('/events/:id/projects/show', async c => { const e = await boss(c); return c.json({ shown: (await db.all('update projects set shown=true where event_id=$1 and publish and not shown returning id', [e.id])).length }) })
  api.delete('/events/:id/projects/:p', async c => { const e = await boss(c), p = need(await db.one('delete from projects where id=$1 and event_id=$2 returning title', [num(c, 'p'), e.id]), 'That project'); await log(db, c.var.u, `Deleted the project “${p.title}”`, 'event', e.id); return c.json({ ok: true }) })
  /** Sets who won, best first, and can make a winner certificate for each person in those teams who came. Nothing shows until it's revealed. */
  api.post('/events/:id/awards', async c => {
    const e = await boss(c), b = await body(c, z.strictObject({ list: z.array(z.strictObject({ project_id: z.number().int(), award: R(80) })).max(20), certificates: z.boolean() })), u = c.var.u
    if (new Set(b.list.map(x => x.project_id)).size < b.list.length) fail(400, 'A project can only win once.')
    if (b.certificates) { must(u, 'certificates.issue'); if (!['live', 'done'].includes(e.status)) fail(409, 'Certificates can go out once the event has started.') }
    const n = await db.tx(async q => {
      await q.one('select 1 from events where id=$1 for update', [e.id]); const old = await q.all('select entry_id,award from projects where event_id=$1 and award_pos is not null', [e.id]), now = new Map<number, string>(); await q.all(`update projects set award='',award_pos=null where event_id=$1`, [e.id]); let n = 0
      for (const [i, x] of b.list.entries()) {
        const p = need(await q.one('update projects set award=$3,award_pos=$4 where id=$1 and event_id=$2 returning entry_id', [x.project_id, e.id, x.award, i + 1]), 'That project'), fresh = !old.some(o => o.entry_id == p.entry_id); now.set(p.entry_id, x.award)
        if (b.certificates) for (const a of await q.all('select id,name,email from attendees where entry_id=$1 and active and checked_in_at is not null', [p.entry_id])) n += (await q.all(`insert into certificates(code,attendee_id,event_id,name,email,kind,note,issued_by) values($1,$2,$3,$4,$5,'winner',$6,$7) on conflict(attendee_id,kind) where attendee_id is not null do update set note=excluded.note,revoked=false where certificates.revoked and $8 returning code`, [code(10), a.id, e.id, a.name, a.email, x.award, u.id, fresh])).length
      }
      // a certificate can't keep saying something that isn't true any more: a changed prize is corrected, a lost one stops being valid
      for (const o of old) { const award = now.get(o.entry_id); if (award != o.award) await q.all(`update certificates set note=$4,revoked=revoked or $5 where event_id=$1 and kind='winner' and note=$3 and attendee_id in(select id from attendees where entry_id=$2)`, [e.id, o.entry_id, o.award, award ?? o.award, !award]) }
      await q.all('update events set revealed=0 where id=$1', [e.id]); await log(q, u, `Set the winners for “${e.title}”`, 'event', e.id); return n
    }); return c.json({ issued: n })
  })
}
