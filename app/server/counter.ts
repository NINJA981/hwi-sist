// Counters: what people collect with their ticket at an event, like meals and T-shirts, and who has had theirs.
import type { Hono } from 'hono'
import * as z from 'zod'
import { dated, list, type Db, type Q, type Row } from './db.ts'
import { R, S, body, fail, insert, log, need, num, runs, update, type C, type Env } from './kit.ts'

const Counter = z.strictObject({ name: R(60), kind: z.enum(['meal', 'swag']), each: z.number().int().min(1).max(20), stock: z.number().int().min(0).max(100000).nullable(), ask: S(200), closed: z.boolean() })
const ticket = (s: string) => s.split('/').pop()!.toUpperCase()
type Gate = (c: C) => Promise<Row>
/** What one ticket can collect and has collected, for the person holding it. Goes inside a bigger question, so it takes the names of the event and attendee columns there. */
export const mine = (event: string, attendee: string) => list(`select i.name,i.kind,i.each,i.closed,(select count(*)::int from taken t where t.item_id=i.id and t.attendee_id=${attendee}) had from items i where i.event_id=${event} order by i.id`)
/** How each counter did, for the report. */
export const totals = (q: Q, event: number) => q.all('select i.id,i.name,i.kind,i.stock,count(t.item_id)::int given,count(distinct t.attendee_id)::int people from items i left join taken t on t.item_id=i.id where i.event_id=$1 group by i.id order by i.id', [event])

export function counterRoutes(api: Hono<Env>, db: Db, door: Gate, boss: Gate) {
  const one = async (q: Q, c: C, e: Row, lock = '') => need(await q.one(`select * from items where id=$1 and event_id=$2${lock}`, [num(c, 'i'), e.id]), 'That counter')
  /** An answer from registering, whether it was asked of each person or of the team. */
  const said = `coalesce(nullif(a.answers->>i.ask,''),nullif(n.answers->>i.ask,''),'')`
  api.get('/events/:id/counters', async c => {
    const e = await door(c), s = (c.req.query('q') ?? '').trim().slice(0, 60), item = Number(c.req.query('item')) || 0
    const r = (await db.one(`select ${list('select i.*,(select count(*)::int from taken t where t.item_id=i.id) given,(select count(distinct attendee_id)::int from taken t where t.item_id=i.id) people from items i where i.event_id=$1 order by i.id')} list,
      (select count(*)::int from attendees a join entries n on n.id=a.entry_id where a.event_id=$1 and a.active and a.checked_in_at is not null and n.status='confirmed') arrived,
      ${list(`select x.answer,count(*)::int people,count(*) filter(where had)::int had from (select ${said} answer,exists(select 1 from taken t where t.item_id=i.id and t.attendee_id=a.id) had from items i join attendees a on a.event_id=i.event_id and a.active and a.checked_in_at is not null join entries n on n.id=a.entry_id and n.status='confirmed' where i.id=$2 and i.event_id=$1 and i.ask<>'') x group by x.answer order by 2 desc,1 limit 30`)} split,
      ${list('select a.name,a.code,t.at from taken t join attendees a on a.id=t.attendee_id join items i on i.id=t.item_id where t.item_id=$2 and i.event_id=$1 order by t.at desc,t.nth desc limit 8')} recent`, [e.id, item]))!
    return c.json({
      list: dated(r.list, 'created_at'), arrived: r.arrived, recent: dated(r.recent, 'at'),
      asks: e.questions.filter((x: Row) => ['short', 'choice', 'many', 'yes'].includes(x.type)).map((x: Row) => x.label),
      // so the kitchen can see how many of each are still to come
      split: r.split,
      found: s.length < 2 || !item ? [] : await db.all(`select a.code,a.name,n.team_name,a.checked_in_at is not null here,(select count(*)::int from taken t where t.item_id=$3 and t.attendee_id=a.id) had from attendees a join entries n on n.id=a.entry_id where a.event_id=$1 and a.active and n.status='confirmed' and (a.name ilike $2 or n.team_name ilike $2) order by a.name limit 20`, [e.id, '%' + s.replace(/[%_\\]/g, '\\$&') + '%', item]),
    })
  })
  const right = (e: Row, ask?: string) => { if (ask && !e.questions.some((x: Row) => x.label == ask)) fail(400, 'That question isn’t on the form any more. Pick another.') }
  api.post('/events/:id/counters', async c => {
    const e = await boss(c), b = await body(c, Counter.omit({ closed: true })); right(e, b.ask)
    return c.json(await db.tx(async q => {
      await q.one('select 1 from events where id=$1 for update', [e.id]); if ((await q.one('select count(*)::int n from items where event_id=$1', [e.id]))!.n >= 40) fail(409, 'That’s 40 counters already. Delete one first.')
      if (await q.one('select 1 from items where event_id=$1 and lower(name)=lower($2)', [e.id, b.name])) fail(409, 'There’s already a counter with that name.')
      const i = await insert(q, 'items', { ...b, event_id: e.id }); await log(q, c.var.u, `Added the “${b.name}” counter to “${e.title}”`, 'event', e.id); return i
    }))
  })
  api.patch('/events/:id/counters/:i', async c => {
    const e = await boss(c), b = await body(c, Counter.partial())
    await db.tx(async q => {
      const i = await one(q, c, e, ' for update'); if (b.ask != i.ask) right(e, b.ask)
      if (b.name && await q.one('select 1 from items where event_id=$1 and lower(name)=lower($2) and id<>$3', [e.id, b.name, i.id])) fail(409, 'There’s already a counter with that name.')
      await update(q, 'items', i.id, b); await log(q, c.var.u, `Changed the “${i.name}” counter for “${e.title}”`, 'event', e.id)
    }); return c.json({ ok: true })
  })
  api.delete('/events/:id/counters/:i', async c => { const e = await boss(c), i = await one(db, c, e); await db.all('delete from items where id=$1', [i.id]); await log(db, c.var.u, `Deleted the “${i.name}” counter from “${e.title}”`, 'event', e.id); return c.json({ ok: true }) })

  api.post('/events/:id/counters/:i/give', async c => {
    const e = await door(c), b = await body(c, z.strictObject({ code: R(200), extra: z.boolean().optional() })), u = c.var.u
    if (!['open', 'live'].includes(e.status)) fail(409, 'Counters work once the event is open or live.')
    if (b.extra && !runs(u, e)) fail(403, 'Only the people running this event can give extras.')
    return c.json(await db.tx(async q => {
      // one scan at a time for each counter, so two phones can't both hand out the last one, or give one person two
      const i = await one(q, c, e, ' for update')
      const a = await q.one(`select a.id,a.name,a.active,a.event_id,a.checked_in_at,n.status,n.team_name,${said} answer,(select count(*)::int from taken t where t.item_id=i.id and t.attendee_id=a.id) had,(select max(at) from taken t where t.item_id=i.id and t.attendee_id=a.id) at,(select coalesce(max(nth),0) from taken t where t.item_id=i.id and t.attendee_id=a.id) nth
        from attendees a join entries n on n.id=a.entry_id join items i on i.id=$2 where a.code=$1`, [ticket(b.code), i.id])
      if (!a || a.event_id !== e.id) return { ok: false, why: a ? 'This ticket is for a different event.' : 'No ticket has this code.' }
      const who = { name: a.name, team_name: a.team_name, answer: a.answer, had: a.had, each: i.each, code: ticket(b.code) }, stop = (why: string, x: Row = {}) => ({ ok: false, ...who, why, ...x })
      if (!a.active || a.status == 'cancelled') return stop('This ticket was cancelled.')
      if (a.status != 'confirmed') return stop('Still on the waiting list.')
      if (!a.checked_in_at) return stop('Not checked in yet. Send them to the door first.')
      if (i.closed) return stop(`${i.name} is closed right now.`)
      if (a.had >= i.each && !b.extra) return stop(i.each > 1 ? `Already had all ${i.each}` : 'Already had theirs', { at: a.at, extra: true })
      if (i.stock != null && (await q.one('select count(*)::int n from taken where item_id=$1', [i.id]))!.n >= i.stock) return stop('None left')
      await q.all('insert into taken(item_id,attendee_id,nth,by) values($1,$2,$3,$4)', [i.id, a.id, a.nth + 1, u.id])
      if (a.had >= i.each) await log(q, u, `Gave ${a.name} an extra “${i.name}” at “${e.title}”`, 'event', e.id)
      return { ok: true, ...who, had: a.had + 1 }
    }))
  })
  // a wrong scan: whoever made it can take it back, and so can the people running the event
  api.post('/events/:id/counters/:i/undo', async c => {
    const e = await door(c), b = await body(c, z.strictObject({ code: R(200) })), u = c.var.u
    await db.tx(async q => {
      const i = await one(q, c, e, ' for update'), t = need(await q.one('select t.*,a.name from taken t join attendees a on a.id=t.attendee_id where t.item_id=$1 and a.code=$2 and a.event_id=$3 order by t.nth desc limit 1', [i.id, ticket(b.code), e.id]), 'That scan')
      if (t.by !== u.id && !runs(u, e)) fail(403, 'Someone else scanned this. Ask them, or whoever runs the event.')
      await q.all('delete from taken where item_id=$1 and attendee_id=$2 and nth=$3', [i.id, t.attendee_id, t.nth]); await log(q, u, `Took back “${i.name}” for ${t.name} at “${e.title}”`, 'event', e.id)
    }); return c.json({ ok: true })
  })
}
