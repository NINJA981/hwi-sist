// What every group of routes shares: reading input, the rules on who may do what, and small database helpers.
import type { Context } from 'hono'
import { HTTPException } from 'hono/http-exception'
import * as z from 'zod'
import type { Q, Row } from './db.ts'
import { queue, type Send } from './mail.ts'

export type User = { id: number; name: string; email: string; role: string; rank: number; team: string | null; title: string; bio: string; late: string; ask: string; photo: string | null; link: string; socials: Record<string, string>; publish: boolean; welcomed: boolean; term: string; all_teams: boolean; caps: string[] }
export type Env = { Variables: { u: User } }
export type C = Context<Env>
export type Opts = { site: string; setupKey: string; demo?: boolean; ip: (c: Context) => string; turnstile?: { site: string; secret: string }; send?: Send }
export const fail = (s: 400 | 401 | 403 | 404 | 409 | 429, message: string): never => { throw new HTTPException(s, { message }) }
export const need = <T>(v: T | undefined | null, what = 'That'): T => v ?? fail(404, `${what} isn’t here. It may have been removed.`)
export const S = (max = 200) => z.string().trim().max(max, `Keep it under ${max} characters.`)
export const R = (max = 200) => S(max).min(1, 'This can’t be empty.')
/** Finds a web address in someone's words, even one without https://, because mail apps turn those into links too. */
export const linky = (v: string) => /:\/\/|www\.|[a-z0-9-]{2,}\.(com|net|org|in|io|co|app|dev|xyz|info|biz|me|link|top|site|online|shop|store|live|club|page|tk|ru|cn|ly|gl|gg|gle|ai|to|cc|pro|click)(?![a-z0-9])/i.test(v.replace(/asp\.net|socket\.io/gi, ''))
/** A name a stranger types. It ends up in emails from the club, so it can't carry a link or start a new line. */
export const Name = (max = 100) => R(max).refine(v => !/[\p{Cc}\u2028-\u202e\u2066-\u2069]/u.test(v) && !linky(v), 'Use just a name here, without links.')
export const Id = z.number().int().positive().nullable()
export const When = z.iso.datetime({ offset: true, error: 'Pick a date and time.' }).nullable()
export const Email = z.string().trim().toLowerCase().pipe(z.email('That email doesn’t look right.').max(200))
export const Hex = z.string().regex(/^#[0-9a-f]{6}$/i, 'Pick a colour.')
export const Link = z.union([z.literal(''), z.url({ protocol: /^https$/, error: 'Use a full link that starts with https://' }).max(500)])
export const Team = z.string().max(40).nullable()
export const body = async <T extends z.ZodType>(c: Context, s: T): Promise<z.output<T>> => {
  const r = s.safeParse(await c.req.json().catch(() => fail(400, 'That request couldn’t be read.')))
  if (r.success) return r.data
  const i = r.error.issues[0]
  return fail(400, `${i.path.length ? String(i.path.at(-1)).replaceAll('_', ' ') + ': ' : ''}${i.message}`)
}
export const num = (c: Context, k = 'id') => { const n = Number(c.req.param(k)); return Number.isInteger(n) && n > 0 && n < 2 ** 31 ? n : fail(404, 'Not found.') }
/** A date in India, as YYYY-MM-DD, so due dates don't slip a day for people signing in from elsewhere. */
export const ist = (d: Date | string | number) => new Date(d).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' })
export const dayMs = 864e5
/** Due date of a checklist task: days before the start, or after the end when negative. */
export const dueFor = (e: Row, before: number | null) => before == null || !e.starts_at ? null : ist(+new Date(before < 0 ? e.ends_at ?? e.starts_at : e.starts_at) - before * dayMs)
// column names only ever come from the schemas in this file, never from the request
export const insert = (q: Q, t: string, o: Row) => { const k = Object.keys(o); return q.one(`insert into ${t}(${k}) values(${k.map((_, i) => '$' + (i + 1))}) returning *`, k.map(x => pack(o[x]))) as Promise<Row> }
export const update = (q: Q, t: string, id: number, o: Row) => { const k = Object.keys(o); return k.length ? q.one(`update ${t} set ${k.map((x, i) => `${x}=$${i + 2}`)} where id=$1 returning *`, [id, ...k.map(x => pack(o[x]))]) : q.one(`select * from ${t} where id=$1`, [id]) }
export const pack = (v: any) => v && typeof v == 'object' && !(v instanceof Date) ? JSON.stringify(v) : v
export const can = (u: User, cap: string) => u.caps.includes(cap)
export const must = (u: User, cap: string) => { if (!can(u, cap)) fail(403, 'Your role can’t do that. Ask a lead or the president.') }
/** President and vice president. Nothing in the club is out of their reach. */
export const top = (u: User) => u.rank <= 1
export const inTeam = (u: User, team: string | null | undefined) => u.all_teams || (!!team && team === u.team)
export const mustTeam = (u: User, team: string | null | undefined) => { if (!inTeam(u, team)) fail(403, 'That belongs to another team.') }
export const runs = (u: User, e: Row) => can(u, 'events.manage') && inTeam(u, e.team) || e.lead_id === u.id
export const log = (q: Q, u: User | null, action: string, kind: string, ref?: number) => q.all('insert into history(user_id,action,kind,ref) values($1,$2,$3,$4)', [u?.id ?? null, action, kind, ref ?? null])
export const mail = (q: Q, m: { name: string; email: string; subject: string; body: string; kind: string; send_at?: string | null }) => (queue(), insert(q, 'outbox', m))
