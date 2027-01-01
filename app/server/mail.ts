// Sends what's waiting in the Outbox. Message bodies can hold private links, so nothing here logs or returns them.
import type { Db, Q } from './db.ts'
import { letter } from './letters.ts'
export type Letter = { id: number; name: string; email: string; subject: string; body: string }
export type Send = (l: Letter[]) => Promise<{ sent: number[]; bad: number[]; left: number }>
export const BATCH = 10

let queued = false
export const queue = () => { queued = true }
/** True once after something was queued, so ordinary requests cost nothing extra. */
export const due = () => { const q = queued; queued = false; return q }

/** The club's own Gmail, through the small script in mail/Code.gs. */
export const gmail = (url: string, key: string): Send => async l => {
  const r = await fetch(url, { method: 'POST', body: JSON.stringify({ key, messages: l }), signal: AbortSignal.timeout(25_000) })
  const d = await r.json().catch(() => null) as any
  if (!Array.isArray(d?.sent)) throw new Error('The mail script said no: ' + (['key', 'busy'].includes(d?.error) ? d.error : r.status))
  return d
}

/**
 * Writes the day-before reminder for events that asked for one. Claiming the event first means two runs can't both write it.
 * An event moved well past the day it was reminded for gets a fresh reminder.
 */
export async function remind(db: Db, site: string) {
  return db.tx(async q => {
    let n = 0
    // each event says how long before it the reminder goes: a day, unless the crew picked another time
    for (const e of await q.all(`update events set reminded_at=now() where remind and status in('approved','open') and starts_at>now() and starts_at<=now()+make_interval(hours => coalesce((reg->>'remind_hours')::int,24))
      and (reminded_at is null or reminded_at<starts_at-make_interval(hours => coalesce((reg->>'remind_hours')::int,24)+6)) returning id,title,starts_at,place,reg`)) {
      const at = new Date(e.starts_at).toLocaleString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Kolkata' })
      for (const a of await q.all(`select a.name,a.email,a.code from attendees a join entries n on n.id=a.entry_id where a.event_id=$1 and a.active and n.status='confirmed' order by a.id`, [e.id])) {
        const m = letter(e, 'reminder', { name: a.name, ticket: `${site}/t/${a.code}`, when: at })
        await q.all(`insert into outbox(name,email,kind,subject,body) values($1,$2,'event',$3,$4)`, [a.name, a.email, m.subject, m.body]); n++
      }
    }
    if (n) queue()
    return n
  })
}

/** One batch. With no ids it takes only what was written after email was switched on, so an old pile never goes out by surprise. */
export async function deliver(db: Db | Q, send: Send, ids?: number[]) {
  if (!ids) await db.all(`insert into settings select 'mail_since',to_jsonb(coalesce(max(id),0)) from outbox on conflict do nothing`)
  // Claiming first means two requests can't send the same message. A claim runs out after ten minutes, in case the sender died.
  const l = await db.all(`update outbox set claimed_at=now(),tries=tries+1 where id in(select id from outbox where status='waiting' and (claimed_at is null or claimed_at<now()-interval '10 minutes')
    and ${ids ? 'id=any($1::int[])' : `tries<5 and (send_at is null or send_at<=now()) and $1::int[] is null and id>(select value::text::int from settings where key='mail_since')`} order by subject='Your HWI page' desc,id limit ${BATCH} for update skip locked) returning id,name,email,subject,body`, [ids ?? null]) as Letter[]
  if (!l.length) return { sent: 0, bad: 0, left: null, more: false }
  const r = await send(l), sent = l.filter(m => r.sent.includes(m.id)).map(m => m.id), rest = l.filter(m => !r.sent.includes(m.id) && !r.bad.includes(m.id)).map(m => m.id)
  if (sent.length) await db.all(`update outbox set status='sent',sent_at=now(),claimed_at=null where id=any($1::int[])`, [sent])
  if (rest.length) await db.all('update outbox set claimed_at=null,tries=tries-1 where id=any($1::int[])', [rest]) // today's limit ran out: not the message's fault
  return { sent: sent.length, bad: r.bad.length, left: r.left, more: l.length == BATCH && !rest.length }
}
