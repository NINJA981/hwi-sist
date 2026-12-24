// The Content Desk: what goes out on the club's social media, from idea to posted.
import type { Hono } from 'hono'
import * as z from 'zod'
import type { Db, Q, Row } from './db.ts'
import { Id, R, S, When, body, can, dueFor, fail, insert, log, must, need, num, runs, update, type C, type Env, type User } from './kit.ts'

export const PLATFORMS = ['instagram', 'linkedin', 'whatsapp', 'youtube', 'x'] as const
/** Pictures stay in Google Drive, so only a Drive link is accepted. */
export const Drive = z.union([z.literal(''), z.url({ protocol: /^https$/, hostname: /^(drive|docs)\.google\.com$/, error: 'Paste a Google Drive link. It starts with https://drive.google.com/' }).max(500)])
const Links = z.union([z.literal(''), z.url({ protocol: /^https$/, error: 'Use a full link that starts with https://' }).max(500)])
const Post = z.strictObject({ title: R(150), event_id: Id, owner: Id, post_at: When, platforms: z.array(z.enum(PLATFORMS)).max(5).transform(l => [...new Set(l)]), captions: z.partialRecord(z.enum(PLATFORMS), S(5000)), links: z.partialRecord(z.enum(PLATFORMS), Links), brief: S(3000), drive: Drive }).partial()

/** The posts most events need. {words} fill themselves in, so a caption stays right when the date or place changes. */
const PLAN: { title: string; before: number; clock: string; on: typeof PLATFORMS[number][]; brief: string; caption: string }[] = [
  { title: 'Announce it', before: 10, clock: '18:00', on: ['instagram', 'linkedin', 'whatsapp'], brief: 'The poster, with the name, date and place big enough to read on a phone.', caption: '{event} is on.\n\n{summary}\n\nWhen: {date}, {time}\nWhere: {place}\n\nSave your seat: {link}' },
  { title: 'What you’ll do there', before: 7, clock: '18:00', on: ['instagram', 'linkedin'], brief: 'Three or four slides: how it runs, who it’s for, what to bring.', caption: 'Never been to one of these? Here’s how {event} works.\n\nCome with a laptop and a rough idea. We’ll sort out the rest.\n\n{date} at {place}. {link}' },
  { title: 'Meet the people', before: 5, clock: '18:00', on: ['instagram', 'linkedin'], brief: 'Speakers, judges or mentors. Ask each one before using their photo.', caption: 'The people you can ask anything at {event}.\n\nRegister: {link}' },
  { title: 'Three days left', before: 3, clock: '18:00', on: ['instagram', 'whatsapp'], brief: 'A story with a countdown.', caption: 'Three days to {event}. {seats} seats left.\n\n{link}' },
  { title: 'It’s tomorrow', before: 1, clock: '18:00', on: ['instagram', 'whatsapp'], brief: 'What to bring, when doors open, how to find the room.', caption: '{event} is tomorrow.\n\nBe at {place} by {time}. Bring your ticket, a laptop and a charger.' },
  { title: 'Happening today', before: 0, clock: '09:00', on: ['instagram', 'whatsapp'], brief: 'Stories through the day: the door, people working, the demos.', caption: 'Today’s the day. {event}, {time}, {place}.' },
  { title: 'The winners', before: -1, clock: '12:00', on: ['instagram', 'linkedin'], brief: 'One photo for each winning team. Check the spelling of every name.', caption: '{event} is done, and these teams took it:\n\n{winners}\n\nWell built.' },
  { title: 'Recap with photos', before: -3, clock: '18:00', on: ['instagram', 'linkedin'], brief: 'Six to ten photos from the Drive folder. Leave out anyone who asked not to be posted.', caption: '{event}, in photos.\n\nThank you to everyone who came, helped, or stayed to stack chairs.\n\nNext one: follow along.' },
]
const at = (e: Row, before: number | null, clock: string) => { const d = dueFor(e, before); return d && `${d}T${clock}:00+05:30` }
/** Adds the usual posts for an event, skipping any it already has and any whose time has passed. */
export async function plan(q: Q, e: Row, u: User) {
  const have = new Set((await q.all('select lower(title) t from content where event_id=$1', [e.id])).map(r => r.t)); let n = 0
  for (const p of PLAN) {
    const post_at = at(e, p.before, p.clock); if (have.has(p.title.toLowerCase()) || post_at && +new Date(post_at) < Date.now()) continue
    await insert(q, 'content', { title: p.title, event_id: e.id, post_at, before: p.before, clock: p.clock, platforms: p.on, captions: Object.fromEntries(p.on.map(k => [k, p.caption])), brief: p.brief, created_by: u.id }); n++
  }
  return n
}
/** Planned posts keep their distance from the event when it moves, unless they're out already. */
export async function follow(q: Q, e: Row) {
  for (const p of await q.all(`select id,before,clock from content where event_id=$1 and before is not null and stage<>'posted'`, [e.id])) await q.all('update content set post_at=$2 where id=$1', [p.id, at(e, p.before, p.clock)])
}

export function contentRoutes(api: Hono<Env>, db: Db, site: string) {
  const crew = (c: C) => { must(c.var.u, 'club.view'); return c.var.u }
  const one = async (c: C) => { crew(c); return need(await db.one('select * from content where id=$1', [num(c)]), 'That post') }
  api.get('/content', async c => {
    crew(c)
    return c.json({
      list: await db.all(`select p.*,u.name who,a.name approver,e.title event,(select count(*)::int from comments m where m.kind='content' and m.ref=p.id) talk from content p left join users u on u.id=p.owner left join users a on a.id=p.approved_by left join events e on e.id=p.event_id
        where case when p.stage='posted' then p.posted_at>now()-interval '120 days' else e.status is distinct from 'cancelled' end order by p.post_at nulls last,p.id`),
      // what {words} in a caption turn into, event by event
      fill: (await db.all(`select e.id,e.slug,e.title,e.summary,e.starts_at,e.place,greatest(0,e.capacity-(select coalesce(sum(size),0) from entries n where n.event_id=e.id and n.status='confirmed'))::int seats,
        (select string_agg(p.award||': '||coalesce(nullif(n.team_name,''),p.title),E'\\n' order by p.award_pos) from projects p join entries n on n.id=p.entry_id where p.event_id=e.id and p.award_pos is not null and (select count(*) from projects w where w.event_id=e.id and w.award_pos>=p.award_pos)<=e.revealed) winners,
        (select string_agg(x.note||': '||x.name,E'\\n' order by x.note,x.name) from certificates x where x.event_id=e.id and x.kind='winner' and not x.revoked and x.note<>'' and not exists(select 1 from projects w where w.event_id=e.id and w.award_pos is not null)) named
        from events e where e.status<>'cancelled' and exists(select 1 from content p where p.event_id=e.id)`)).map(({ named, ...e }) => ({ ...e, winners: e.winners ?? named ?? '', link: `${site}/e/${e.slug}` })),
    })
  })
  api.get('/content/:id/talk', async c => { const p = await one(c); return c.json(await db.all(`select c.id,c.user_id,c.body,c.created_at,u.name from comments c join users u on u.id=c.user_id where kind='content' and ref=$1 order by c.id`, [p.id])) })
  api.post('/content/:id/talk', async c => { const p = await one(c), b = await body(c, z.strictObject({ body: R(2000) })); return c.json(await insert(db, 'comments', { kind: 'content', ref: p.id, user_id: c.var.u.id, body: b.body })) })
  api.post('/content', async c => {
    const u = crew(c), b = await body(c, Post); if (!b.title) fail(400, 'title: This can’t be empty.')
    const p = await insert(db, 'content', { ...b, stage: Object.values(b.captions ?? {}).some(Boolean) ? 'draft' : 'idea', created_by: u.id }); await log(db, u, `Added the post “${p.title}”`, 'content', p.id); return c.json(p)
  })
  api.patch('/content/:id', async c => {
    const u = crew(c), p = await one(c), b = await body(c, Post), lead = can(u, 'post.write'), said = Object.keys(b).some(k => k == 'event_id' ? b.event_id !== p.event_id : !['owner', 'links', 'brief'].includes(k))
    if (p.stage == 'posted' && said && !lead) fail(409, 'This is already out. Only a lead can change it now.')
    const x: Row = { ...b }
    // a date picked by hand stays put when the event moves
    if (b.post_at !== undefined && +new Date(b.post_at ?? 0) != +new Date(p.post_at ?? 0)) x.before = null
    if (p.stage == 'idea' && Object.values(b.captions ?? {}).some(Boolean)) x.stage = 'draft'
    // what was approved is what goes out: a change by anyone else needs another look
    if (p.stage == 'approved' && said && !lead) { x.stage = 'review'; x.approved_by = null }
    const n = (await update(db, 'content', p.id, x))!; await log(db, u, `Changed the post “${n.title}”`, 'content', p.id); return c.json(n)
  })
  api.post('/content/:id/move', async c => {
    const u = crew(c), p = await one(c), { to } = await body(c, z.strictObject({ to: z.enum(['idea', 'draft', 'review', 'approved', 'posted']) })), lead = can(u, 'post.write')
    if (to == p.stage) return c.json(p)
    if (to == 'approved' && !lead) fail(403, 'A lead has to approve this.')
    if (to == 'posted' && p.stage != 'approved') fail(409, 'It needs approval before it goes out.')
    if (p.stage == 'posted' && !lead) fail(403, 'Only a lead can take this back.')
    if (['review', 'approved'].includes(to) && p.stage != 'posted') {
      if (!p.platforms.length) fail(409, 'Pick where it goes first.')
      const bare = p.platforms.filter((k: string) => !p.captions[k]?.trim()); if (bare.length) fail(409, `Still no caption for ${bare.join(', ')}.`)
      if (to == 'approved' && !p.post_at) fail(409, 'Pick when it goes out first.')
    }
    // the stage it was in is part of the change, so two people can't move it at once
    const n = await db.one(`update content set stage=$3,approved_by=case when $3='approved' then case when stage='posted' then approved_by else $4::int end when $3='posted' then approved_by end,posted_at=case when $3='posted' then now() end where id=$1 and stage=$2 returning *`, [p.id, p.stage, to, u.id])
    if (!n) fail(409, 'Someone else just moved this. Refresh to see where it is.')
    await log(db, u, `Moved the post “${p.title}” to ${to}`, 'content', p.id); return c.json(n)
  })
  api.delete('/content/:id', async c => {
    const u = crew(c), p = await one(c); if (!can(u, 'post.write') && p.created_by !== u.id) fail(403, 'Only a lead, or whoever added it, can delete this.')
    await db.tx(async q => { await q.all(`delete from comments where kind='content' and ref=$1`, [p.id]); await q.all('delete from content where id=$1', [p.id]); await log(q, u, `Deleted the post “${p.title}”`, 'content') }); return c.json({ ok: true })
  })
  api.post('/events/:id/content-plan', async c => {
    const u = crew(c), e = need(await db.one('select * from events where id=$1', [num(c)]), 'That event'); if (!can(u, 'post.write') && !runs(u, e)) fail(403, 'A lead, or whoever runs the event, can plan its posts.')
    return c.json({ added: await db.tx(async q => { await q.one('select 1 from events where id=$1 for update', [e.id]); const n = await plan(q, e, u); if (n) await log(q, u, `Planned ${n} posts for “${e.title}”`, 'event', e.id); return n }) })
  })
}
