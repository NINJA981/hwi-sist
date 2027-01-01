import { BATCH, deliver, queue } from './mail.ts'
import { letter, MAIL_KINDS } from './letters.ts'
import { contentRoutes, follow, plan } from './content.ts'
import { crewDay, publicDay } from './day.ts'
import { counterRoutes, TOTALS } from './counter.ts'
import { Hono, type Context } from 'hono'
import { HTTPException } from 'hono/http-exception'
import { bodyLimit } from 'hono/body-limit'
import { getCookie, setCookie, deleteCookie } from 'hono/cookie'
import * as z from 'zod'
import { dated, list, CAPS, type Db, type Q, type Row } from './db.ts'
import { check, code, hash, hurried, KEY, limited, network, sha, token } from './auth.ts'
import { Email, Hex, Id, Link, Name, R, S, Team, When, body, can, dueFor, fail, inTeam, insert, ist, linky, log, mail, must, mustTeam, need, num, pack, runs, top, update, type C, type Env, type Opts, type User } from './kit.ts'



// ---------- input
/** A profile on one site: a full link, a link without https://, or just the handle (with or without @). Always stored as a full https link. */
const social = (host: string, path: string, name: string) => z.string().trim().max(200).transform((v, x) => {
  if (!v) return ''
  const h = v.replace(/^@/, '')
  if (/^[\w.-]+$/.test(h) && !h.endsWith('.com')) return `https://www.${host}/${path}${h}`
  try {
    const u = new URL(/^https?:\/\//i.test(v) ? v : 'https://' + v)
    if (u.hostname.replace(/^(www|[a-z]{2})\./, '') != host || u.pathname.length < 2) throw 0
    return 'https://www.' + host + u.pathname.replace(/\/+$/, '')
  } catch { x.addIssue({ code: 'custom', message: `That doesn’t look like a ${name} link. Paste your profile link or your username.` }); return z.NEVER }
})
const Socials = z.strictObject({ linkedin: social('linkedin.com', 'in/', 'LinkedIn'), github: social('github.com', '', 'GitHub'), instagram: social('instagram.com', '', 'Instagram') }).partial()
  .transform(o => Object.fromEntries(Object.entries(o).filter(([, v]) => v)))
/** A picture on a certificate: one uploaded here, or a link to one already online. */
const Img = z.union([z.literal(''), z.string().regex(/^\/api\/public\/image\/[A-Z0-9]{16}$/), z.url({ protocol: /^https$/ }).max(500)])
const KINDS = ['participant', 'winner', 'crew', 'guest'] as const
const CertText = z.strictObject({ heading: S(80), body: S(400) })
/** Where one thing sits on the page: x, y and w are percentages of the paper, z is its size next to normal. */
const Spot = z.strictObject({ x: z.number().min(0).max(100), y: z.number().min(0).max(100), w: z.number().min(2).max(100), z: z.number().min(.3).max(4).optional(), align: z.enum(['left', 'center', 'right']).optional(), color: z.union([z.literal(''), Hex]).optional(), hide: z.boolean().optional() })
const Arranged = z.strictObject({
  at: z.partialRecord(z.enum(['logo', 'org', 'heading', 'intro', 'name', 'body', 'sign0', 'sign1', 'sign2', 'footer', 'link', 'qr']), Spot),
  extra: z.array(Spot.extend({ text: S(300), image: Img })).max(10),
})
const CertDesign = z.strictObject({
  style: z.enum(['classic', 'modern', 'bold', 'minimal']), size: z.enum(['landscape', 'portrait']), font: z.enum(['serif', 'sans', 'display']),
  paper: Hex, ink: Hex, accent: Hex, background: Img, logo: Img, org: S(80), intro: S(80), qr: z.boolean(), footer: S(200),
  texts: z.strictObject(Object.fromEntries(KINDS.map(k => [k, CertText])) as Record<typeof KINDS[number], typeof CertText>).partial(),
  signs: z.array(z.strictObject({ name: S(80), title: S(80), image: Img })).max(3),
  // things placed by hand, kept apart for wide and tall paper; without it the style arranges the page
  layout: z.strictObject({ landscape: Arranged, portrait: Arranged }).partial(),
}).partial()
/** The design a certificate of this event gets: the club's, with whatever the event changed on top. */
const designFor = (club: Row, ev: Row) => ({ ...club, ...ev, texts: { ...club?.texts, ...ev?.texts } })
const Pass = z.string().regex(KEY, 'Refresh the page and try again.')
/** note shows text and asks nothing. per 'person' asks it of each person in a team. Answers are kept under the label, so labels can't repeat. */
const QTYPES = ['short', 'long', 'choice', 'many', 'yes', 'email', 'phone', 'number', 'date', 'url', 'file', 'note'] as const
/** A pattern the crew wrote, like a register number. It has to match the whole answer. */
const compiles = (p: string) => { try { new RegExp(p); return true } catch { return false } }
const Question = z.strictObject({ label: R(200), type: z.enum(QTYPES), options: z.array(R(100)).max(30).optional(), required: z.boolean(), per: z.enum(['team', 'person']).optional(), hint: S(300).optional(),
  // optional extras: words in the empty box, limits, a pattern, when it shows, an “Other” box, how many picks, seats per choice, and buttons instead of a list
  placeholder: S(100).optional(), min: z.number().min(-1e9).max(1e9).nullable().optional(), max: z.number().min(-1e9).max(1e9).nullable().optional(),
  pattern: S(200).refine(compiles, 'That pattern isn’t valid.').optional(), pattern_msg: S(120).optional(), show_if: z.strictObject({ q: R(200), is: S(100) }).nullable().optional(),
  other: z.boolean().optional(), max_picks: z.number().int().min(1).max(30).nullable().optional(), limits: z.record(z.string(), z.number().int().min(0).max(20000)).optional(), style: z.enum(['list', 'buttons']).optional() })
const Questions = z.array(Question)
  .max(40).refine(qs => new Set(qs.map(q => q.label.toLowerCase())).size == qs.length, 'Two questions have the same wording. Make each one different.')
  .refine(qs => qs.every(q => !['choice', 'many'].includes(q.type) || q.options?.length), 'A pick-from-a-list question needs at least one choice.')
  .refine(qs => qs.every((q, i) => !q.show_if || qs.slice(0, i).some(x => x.label == q.show_if!.q && x.type != 'note')), 'A question can only depend on one that comes before it.')
  .refine(qs => qs.every(q => q.min == null || q.max == null || q.min <= q.max), 'The smallest can’t be bigger than the biggest.')
const Mailt = z.strictObject({ subject: S(150), body: S(3000) }).partial()
const Words = ['full_button', 'open_heading', 'full_heading', 'closed', 'not_open', 'in_title', 'wait_title', 'review_title', 'save_note', 'privacy', 'code_label'] as const
/** How registration works for an event, past seats and dates. Nothing set means how it always worked. */
const Reg = z.strictObject({
  waitlist: z.enum(['auto', 'manual', 'off']), waitlist_max: z.number().int().min(0).max(20000).nullable(), teams_max: z.number().int().min(1).max(20000).nullable(),
  domains: z.array(z.string().trim().toLowerCase().regex(/^[a-z0-9-]+(\.[a-z0-9-]+)+$/, 'Write each domain like sist.ac.in.')).max(10), code: S(40),
  phone: z.enum(['off', 'optional', 'required']), team_name: z.enum(['required', 'optional']), finder: z.boolean(), edit: z.boolean(),
  cancel_hours: z.number().int().min(0).max(720).nullable(), remind_hours: z.number().int().min(1).max(168),
  labels: z.strictObject({ name: S(40), email: S(40), phone: S(40), team: S(40), you: S(40), person: S(40) }).partial(),
  words: z.strictObject(Object.fromEntries(Words.map(k => [k, S(300)])) as Record<typeof Words[number], ReturnType<typeof S>>).partial(),
  emails: z.strictObject(Object.fromEntries(MAIL_KINDS.map(k => [k, Mailt])) as Record<typeof MAIL_KINDS[number], typeof Mailt>).partial(),
}).partial()
const Url = Link.refine(v => v, 'Add the link.')
const Item = z.strictObject({ title: S(200), text: S(2000), time: S(60), day: z.number().int().min(0).max(30).nullable(), image: Link, link: Link }).partial()
const BLOCKS = ['text', 'schedule', 'people', 'faq', 'prizes', 'sponsors', 'gallery', 'links', 'contact'] as const
const Page = z.strictObject({
  tone: z.enum(['yellow', 'white', 'black', 'blue', 'green', 'pink']), cover: Link, hide: z.array(z.enum(['when', 'place', 'teams', 'seats', 'about'])).max(5),
  intro: S(2000), done: S(2000), button: S(40),
  blocks: z.array(z.strictObject({ type: z.enum(BLOCKS), title: S(120), body: S(10000), hidden: z.boolean().optional(), items: z.array(Item).max(100) })).max(30),
}).partial()
const Day = z.strictObject({ label: S(80), starts_at: When.refine(v => v, 'Each day needs a start time.'), ends_at: When.refine(v => v, 'Each day needs an end time.'), place: S() })
const SHAPE: Record<string, [RegExp, string]> = {
  email: [/^[^\s@]+@[^\s@]+\.[^\s@]+$/, 'needs an email address'], phone: [/^\+?[0-9][0-9 ()-]{6,19}$/, 'needs a phone number'], number: [/^-?\d+(\.\d+)?$/, 'needs a number'],
  date: [/^\d{4}-\d{2}-\d{2}$/, 'needs a date'], url: [/^https?:\/\/\S+\.\S+$/, 'needs a full link, starting with https://'],
}
/** Checks answers against the questions. who: 'team' for the questions asked once, 'person' for those asked of everyone. A many-choice answer is one choice per line. */
/** Whether a question shows, given what's been answered so far. A question shows when the one it depends on has that answer among its picks, or any answer if none is named. */
export const shows = (q: any, seen: Record<string, string>) => { if (!q.show_if) return true; const v = String(seen[q.show_if.q] ?? ''); return q.show_if.is ? v.split('\n').includes(q.show_if.is) : !!v.trim() }
/** Checks answers against the questions. who: 'team' for the questions asked once, 'person' for those asked of everyone. A many-choice answer is one choice per line.
 * seen: answers from the other part of the form, for questions that depend on them. A question that doesn't show isn't asked, and nothing is kept for it. */
const answersFor = (qs: any[], given: Record<string, string> = {}, who: 'team' | 'person' = 'team', name = '', seen: Record<string, string> = {}) => {
  const out: Record<string, string> = {}, of = name ? ` (${name})` : ''
  for (const q of qs) {
    if (q.type == 'note' || (q.per == 'person') != (who == 'person') || !shows(q, { ...seen, ...given, ...out })) continue
    let v = String(given[q.label] ?? '').trim()
    if (q.type == 'many') {
      const pick = [...new Set(v.split('\n').map(x => x.trim()).filter(Boolean))], odd = pick.filter(x => !q.options?.includes(x))
      if (odd.length > (q.other ? 1 : 0)) fail(400, `Pick from the options for “${q.label}”${of}.`)
      if (odd.some(x => x.length > 200)) fail(400, `Keep “Other” for “${q.label}”${of} short.`)
      if (q.max_picks && pick.length > q.max_picks) fail(400, `Pick at most ${q.max_picks} for “${q.label}”${of}.`)
      v = [...q.options.filter((x: string) => pick.includes(x)), ...odd].join('\n')
    }
    if (q.type == 'yes' && v && v != 'Yes') fail(400, `“${q.label}”${of} can only be ticked.`)
    if (q.required && !v) fail(400, `“${q.label}”${of} needs an answer.`)
    if (v && q.type == 'choice' && !q.options?.includes(v) && !(q.other && v.length <= 200)) fail(400, `Pick one of the options for “${q.label}”${of}.`)
    const shape = SHAPE[q.type == 'file' ? 'url' : q.type]
    if (v && shape && !shape[0].test(v)) fail(400, `“${q.label}”${of} ${shape[1]}.`)
    if (v && q.type == 'date' && isNaN(+new Date(v))) fail(400, `“${q.label}”${of} needs a real date.`)
    if (v && (q.min != null || q.max != null)) {
      // numbers are checked by value, dates by day (as days since 1970), and words by how many letters
      const n = q.type == 'number' ? Number(v) : q.type == 'date' ? +new Date(v) / 864e5 : [...v].length, unit = q.type == 'number' || q.type == 'date' ? '' : ' characters'
      const show = (x: number) => q.type == 'date' ? new Date(x * 864e5).toISOString().slice(0, 10) : String(x)
      if (q.min != null && n < q.min) fail(400, `“${q.label}”${of} needs at least ${show(q.min)}${unit}.`)
      if (q.max != null && n > q.max) fail(400, `“${q.label}”${of} can be at most ${show(q.max)}${unit}.`)
    }
    if (v && q.pattern && !new RegExp(`^(?:${q.pattern})$`, 'i').test(v)) fail(400, q.pattern_msg ? `“${q.label}”${of}: ${q.pattern_msg}` : `“${q.label}”${of} isn’t in the right form.`)
    if (v) out[q.label] = v
  }
  return out
}
/** Choices that only have so many places, like a workshop with 30 seats. Counts what others already picked, leaving out this registration's own earlier answers. */
async function places(q: Q, e: Row, team: Record<string, string>, people: Record<string, string>[], not?: { entry: number; attendee?: number }) {
  for (const x of e.questions as Row[]) {
    if (!x.limits || !Object.keys(x.limits).length) continue
    const mine = (x.per == 'person' ? people : [team]).flatMap(a => String(a[x.label] ?? '').split('\n')).filter(Boolean)
    if (!mine.some(v => v in x.limits)) continue
    const l = x.per == 'person'
      ? await q.all(`select a.answers->>$2 v from attendees a join entries n on n.id=a.entry_id where a.event_id=$1 and a.active and n.status<>'cancelled' and ${not?.attendee ? 'a.id<>$3' : 'n.id<>$3'}`, [e.id, x.label, not?.attendee ?? not?.entry ?? 0])
      : await q.all(`select answers->>$2 v from entries where event_id=$1 and status<>'cancelled' and id<>$3`, [e.id, x.label, not?.entry ?? 0])
    const used: Record<string, number> = {}; for (const r of l) for (const v of String(r.v ?? '').split('\n')) used[v] = (used[v] ?? 0) + 1
    for (const v of new Set(mine)) if (v in x.limits && (used[v] ?? 0) + mine.filter(m => m == v).length > x.limits[v]) fail(409, `“${v}” is full. Pick something else for “${x.label}”.`)
  }
}

// ---------- rules

export const gaps = (e: Row) => ([
  ['A one-line summary', e.summary], ['A date', e.starts_at], ['A place', e.place], ['Number of seats', e.capacity > 0],
  ['About the event', e.about], ['Someone in charge', e.lead_id], ['Registration times', e.opens_at && e.closes_at], ['A crew', e.crew_count > 0],
] as [string, any][]).filter(g => !g[1]).map(g => g[0])
/** What the board has to know before an event can go for approval. A date can wait; these can't. */
export const needs = (e: Row) => gaps(e).filter(g => ['About the event', 'A place', 'Number of seats'].includes(g))
/** Fewer votes than this and people could guess who said what. */
const FEW = 3
/** Until an event is approved its tasks stay on its own page, out of Work. soon: let through the ones its approval is waiting for. */
const held = (soon = false) => `exists(select 1 from events h where h.id=tasks.event_id and h.status in('draft','proposed','cancelled')${soon ? ` and not(h.status='proposed' and tasks.approval)` : ''})`
/** How many people can vote on an idea. */
const VOTERS = `(select count(*)::int from users u join roles r on r.id=u.role where u.active and (r.rank<=1 or r.caps @> '"club.view"'))`
const EVENT = `select e.*, t.name team_name, l.name lead_name,
 (select count(*)::int from event_crew c where c.event_id=e.id) crew_count,
 (select coalesce(sum(size),0)::int from entries n where n.event_id=e.id and status='confirmed') seats,
 (select coalesce(sum(size),0)::int from entries n where n.event_id=e.id and status='waitlisted') waiting,
 (select count(*)::int from attendees a where a.event_id=e.id and active and checked_in_at is not null) arrived,
 coalesce((select p.closed and p.yes+p.no>=${FEW} from polls p where p.event_id=e.id),false) vote_ended
 from events e left join teams t on t.id=e.team left join users l on l.id=e.lead_id`
/** Whole events that came inside a list, with real dates again. */
const whole = (l: Row[]) => dated(l, 'starts_at', 'ends_at', 'opens_at', 'closes_at', 'created_at', 'reminded_at')
const event = async (q: Q, id: number) => need(await q.one(EVENT + ' where e.id=$1', [id]), 'That event')

// The waiting list moves in order: if the next team doesn't fit, nobody behind it jumps ahead.
async function promote(q: Q, id: number, site: string) {
  const e = need(await q.one('select * from events where id=$1 for update', [id]))
  // when the crew picks people by hand, nobody moves up on their own
  if (!['approved', 'open', 'live'].includes(e.status) || e.reg?.waitlist == 'manual') return
  const u = (await q.one(`select coalesce(sum(size),0)::int n, count(*)::int t from entries where event_id=$1 and status='confirmed'`, [id]))!
  let free = e.capacity - u.n, teams = u.t
  for (const w of await q.all(`select * from entries where event_id=$1 and status='waitlisted' order by id`, [id])) {
    if (w.size > free || (e.reg?.teams_max && teams >= e.reg.teams_max)) break
    free -= w.size; teams++
    await q.all(`update entries set status='confirmed' where id=$1`, [w.id])
    for (const a of await q.all('select * from attendees where entry_id=$1 and active', [w.id]))
      await mail(q, { name: a.name, email: a.email, kind: 'ticket', ...letter(e, 'promoted', { name: a.name, ticket: `${site}/t/${a.code}`, team: w.team_name }) })
  }
}

const MOVES: Record<string, Record<string, 'events.manage' | 'events.approve'>> = {
  draft: { proposed: 'events.approve', cancelled: 'events.manage' },
  proposed: { approved: 'events.approve', draft: 'events.approve' },
  approved: { open: 'events.manage', live: 'events.manage', cancelled: 'events.approve' },
  open: { live: 'events.manage', approved: 'events.manage', cancelled: 'events.approve' },
  live: { done: 'events.manage', open: 'events.manage' }, done: { live: 'events.approve' }, cancelled: { draft: 'events.approve' },
}
const STAGES: Record<string, string[]> = {
  new: ['shortlisted', 'rejected', 'withdrawn'], shortlisted: ['interview', 'proposed', 'rejected', 'withdrawn'], interview: ['proposed', 'rejected', 'withdrawn'],
  proposed: ['selected', 'interview', 'rejected', 'withdrawn'], selected: [], rejected: ['new'], withdrawn: ['new'],
}

export const CSP = "default-src 'self'; script-src 'self' https://challenges.cloudflare.com; frame-src https://challenges.cloudflare.com; style-src 'self' 'unsafe-inline'; font-src 'self'; img-src 'self' data: https:; connect-src 'self'; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'"
export const headers = async (c: Context, next: () => Promise<void>) => { await next(); for (const [k, v] of Object.entries({ 'Content-Security-Policy': CSP, 'Strict-Transport-Security': 'max-age=31536000', 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'same-origin', 'Permissions-Policy': 'camera=(self), microphone=(), geolocation=()' })) c.header(k, v) }
const jpeg = (c: Context, p: Row | undefined | null, cache: string) => c.body(Uint8Array.from(atob(need(p, 'That photo').data), x => x.charCodeAt(0)), 200, { 'Content-Type': 'image/jpeg', 'X-Content-Type-Options': 'nosniff', 'Cache-Control': cache })
const esc = (s: string) => s.replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`)
const icsText = (s: string) => s.replace(/[\\;,]/g, '\\$&').replace(/\r?\n/g, '\\n')
const icsTime = (v: string | Date) => new Date(v).toISOString().replace(/[-:]|\.\d+/g, '')
/** Lines are cut at 75 bytes, as the format asks, without splitting a letter. */
const icsFold = (l: string) => { let out = '', n = 0; for (const ch of l) { const b = Buffer.byteLength(ch); if (n + b > 73) { out += '\r\n '; n = 1 } out += ch; n += b } return out }
function calendar(t: Row, link: string) {
  const days: Row[] = t.days?.length > 1 ? t.days : [{ starts_at: t.starts_at, ends_at: t.ends_at, place: t.place }]
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//HWI SIST//Events//EN', ...days.flatMap((d, i) => ['BEGIN:VEVENT', `UID:${sha(t.code).slice(0, 24)}-${i}@hwi-sist`, 'DTSTAMP:' + icsTime(new Date()), 'DTSTART:' + icsTime(d.starts_at), 'DTEND:' + icsTime(d.ends_at ?? +new Date(d.starts_at) + 72e5 as any),
    'SUMMARY:' + icsText(t.title + (days.length > 1 ? `, ${d.label || 'Day ' + (i + 1)}` : '')), 'LOCATION:' + icsText(d.place || t.place || ''), 'DESCRIPTION:' + icsText('Your ticket: ' + link), 'URL:' + link, 'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:' + icsText(t.title), 'TRIGGER:-PT2H', 'END:VALARM', 'END:VEVENT']), 'END:VCALENDAR', ''].map(icsFold).join('\r\n')
}
/** Which parts of the app this address draws with, and what it asks the server first. The page lists them, so the phone fetches everything at once
 * instead of finding out about each one from the last. Every question here has to be one the page really asks, or it's asked for nothing. */
function ahead(path: string, inside: boolean): [string[], string[]] {
  const [a, b, d, e] = path.split('/').filter(Boolean); if (!/^[\w/-]*$/.test(path)) return [[], []]
  if (a != 'app') return [['public', ...(a == 't' || a == 'live' ? ['qrcode'] : a == 'verify' && b ? ['cert'] : [])],
    a == 'e' ? b ? ['public/events/' + b] : ['public/events', 'public/past'] : a == 'apply' ? ['public/apply', 'public/state'] : a == 't' && b ? ['public/ticket/' + b] : a == 'live' && b ? ['public/live/' + b] : a == 'projects' ? ['public/projects'] : a == 'verify' && b && b.toUpperCase() != 'SAMPLE' ? ['public/verify/' + b] : []]
  if (b == 'invite') return [[], []]
  if (!inside) return [[], ['me', 'public/state']]
  // the daily hello opens on top of Today, so both come along
  return [[b ?? 'welcome', ...(e == 'checkin' || e == 'counter' ? ['jsqr'] : [])], ['me', ...(!b ? ['today'] : b == 'work' && !d ? ['tasks'] : b == 'events' ? [d ? 'events/' + d : 'events'] : [])]]
}
/** WhatsApp and friends don't run our code, so a shared event link needs its name and date in the page itself. */
export async function shell(q: Q, html: string, path: string, site: string, cookie = '') {
  const [parts, asks] = ahead(path, /(^|;\s*)hwi=/.test(cookie))
  html = html.replace(/<link [^>]*data-for="([^"]*)"[^>]*>/g, (l, names) => names.split(' ').some((n: string) => parts.includes(n)) ? l.replace(/ data-for="[^"]*"/, '') : '')
    .replace('</head>', () => asks.map(a => `<link rel="preload" as="fetch" crossorigin href="/api/${a}">`).join('') + '</head>')
  // the public pages are yellow from the first moment, not white until the code arrives
  if (/^\/(e|apply|t|verify|projects|judge|find|my)(\/|$)/.test(path)) html = html.replace('<html lang="en">', '<html lang="en" style="background:#fac800">')
  // only the crew app can be installed; the public pages stay an ordinary website
  if (/^\/app(\/|$)/.test(path)) return html.replace('initial-scale=1"', 'initial-scale=1,viewport-fit=cover"').replace('<title>', '<link rel="manifest" href="/app.webmanifest"><meta name="theme-color" content="#fac800"><meta name="apple-mobile-web-app-title" content="HWI SIST"><title>')
  html = html.replace(/<div id="splash".*?<\/div>(?=<div id="root")/s, '')
  const v = /^\/verify\/([A-Za-z0-9]+)\/?$/.exec(path)
  if (v) {
    const x = await q.one('select x.name,e.title from certificates x join events e on e.id=x.event_id where x.code=$1 and not x.revoked', [v[1].toUpperCase()]).catch(() => null); if (!x) return html
    const og = Object.entries({ title: `${x.name}: ${x.title}`, description: 'A certificate from HWI SIST. Open it to check it’s real.', url: site + path, image: site + '/og.png', site_name: 'HWI SIST', type: 'website' }).map(([k, s]) => `<meta property="og:${k}" content="${esc(s)}">`).join('')
    return html.replace(/<title>.*?<\/title>/s, () => `<title>Certificate</title>${og}<meta name="twitter:card" content="summary_large_image">`)
  }
  const m = /^\/(e|apply|projects)(?:\/([\w-]+))?\/?$/.exec(path); if (!m) return html
  const e = m[2] && m[1] == 'e' ? await q.one(`select title,summary,starts_at,place,page from events where slug=$1 and status in('approved','open','live','done','cancelled')`, [m[2]]).catch(() => null) : null
  const t = e ? e.title : m[1] == 'e' ? 'Events at HWI SIST' : m[1] == 'projects' ? 'Built at HWI SIST' : 'Join the HWI SIST crew'
  const d = e ? [e.starts_at && new Date(e.starts_at).toLocaleString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Kolkata' }), e.place, e.summary].filter(Boolean).join('. ') : m[1] == 'e' ? 'Hackathons, workshops and more from the HackWithIndia chapter at Sathyabama.' : m[1] == 'projects' ? 'What teams made at our hackathons.' : 'You don’t have to code. You do have to turn up.'
  const og = Object.entries({ title: t, description: d, url: site + path, image: e?.page?.cover || site + '/og.png', site_name: 'HWI SIST', type: 'website' }).map(([k, v]) => `<meta property="og:${k}" content="${esc(v)}">`).join('')
  return html.replace(/<title>.*?<\/title>/s, () => `<title>${esc(t)}</title><meta name="description" content="${esc(d)}">${og}<meta name="twitter:card" content="summary_large_image">`)
}

export function createApp(db: Db, o: Opts) {
  const app = new Hono<Env>()
  app.onError((e, c) => {
    if (e instanceof HTTPException) return c.json({ error: e.message }, e.status)
    const k = (e as any).code
    if (k == '23505') return c.json({ error: 'That already exists.' }, 409)
    if (k == '23503' || k == '23514' || k == '22003') return c.json({ error: 'Something in that form doesn’t match what’s saved. Refresh and try again.' }, 400)
    console.error(e)
    return c.json({ error: 'Something broke on our side. Try again in a minute.' }, 500)
  })
  const TOP = `select 1 from users u join roles r on r.id=u.role where u.active and r.rank<=1${o.demo ? '' : ' and u.pass is not null'}` // sample people have no passwords
  // The public team page reads these two. A person is here only after they switch their own profile on.
  app.get('/api/public/crew', async c => { const who = await db.all('select u.name,u.title,u.team,u.bio,u.late,u.ask,u.link,u.socials,p.v from users u left join photos p on p.user_id=u.id where u.publish and u.active'); c.header('Cache-Control', 'public, max-age=60'); return c.json(who.map(({ v, ...u }) => ({ ...u, photo: v ? '/api/public/photo/' + v : '' }))) })
  app.get('/api/public/photo/:v', async c => jpeg(c, await db.one('select p.data from photos p join users u on u.id=p.user_id where p.v=$1 and u.publish and u.active', [c.req.param('v')]), 'public, max-age=3600'))
  const api = new Hono<Env>()
  const ip = (c: Context) => network(o.ip(c))
  // A custom header can't be sent by another site's form, which is what stops forged requests.
  api.use('*', async (c, next) => {
    if (c.req.method != 'GET' && c.req.header('x-hwi') != '1') fail(403, 'That request didn’t come from this site.')
    await next(); c.header('Cache-Control', 'no-store')
  })
  // counts what really arrives, because the length a visitor claims can be left out
  api.use('*', bodyLimit({ maxSize: 200_000, onError: () => fail(400, 'That’s too much text.') }))
  const login = async (c: C, id: number) => {
    const t = token()
    await db.all('delete from sessions where expires_at<now()'); await db.all(`delete from limits where until<now()-interval '1 hour'`)
    await db.all(`insert into sessions values($1,$2,now()+interval '14 days')`, [sha(t), id])
    setCookie(c, 'hwi', t, { httpOnly: true, sameSite: 'Lax', path: '/', maxAge: 14 * 86400, secure: o.site.startsWith('https') })
  }
  /** One setting inside a bigger question. The name is always written here in the code. */
  const kept = (k: string) => `(select value from settings where key='${k}')`
  const setting = async (k: string) => (await db.one('select value from settings where key=$1', [k]))?.value

  // ---------- open to everyone
  const pub = new Hono<Env>()
  const calm = (c: Context, k: string, n: number) => { if (hurried(`${k}:${ip(c)}`, n)) fail(429, 'Too many tries. Wait a minute.') }
  const slow = async (c: Context, k: string, n: number) => { if (await limited(db, `${k}:${ip(c)}`, n)) fail(429, 'Too many tries. Wait a minute.') }
  /** A page opened with a private code. A whole hall on one Wi-Fi looks like one visitor, so right codes have plenty of room and only wrong ones are counted strictly. */
  const opens = async <T,>(c: Context, k: string, get: () => Promise<T>) => { calm(c, k, 4000); try { return await get() } catch (e: any) { if (e?.status == 404) await slow(c, k + '?', 120); throw e } }
  const human = async (c: Context) => {
    if (!o.turnstile) return
    const r = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ secret: o.turnstile.secret, response: c.req.header('x-turnstile') ?? '', remoteip: o.ip(c) }) }).then(r => r.json() as Promise<{ success: boolean }>).catch(() => fail(409, 'We couldn’t check that you’re a person. Try again.'))
    if (!r.success) fail(403, 'We couldn’t check that you’re a person. Wait for the tick, then try again.')
  }
  pub.get('/state', async c => {
    const s = (await db.one(`select exists(select 1 from users) begun,${kept('recruiting')} recruiting,${o.demo ? list('select u.id,u.name,r.name role from users u join roles r on r.id=u.role where u.id in(select min(id) from users where active group by role) order by r.rank') : `'[]'::json`} people`))!
    return c.json({ setup: !s.begun, demo: !!o.demo, turnstile: o.turnstile?.site ?? null, recruiting: s.recruiting ?? undefined, people: s.people })
  })
  pub.post('/setup', async c => {
    await slow(c, 'setup', 10)
    const b = await body(c, z.strictObject({ key: z.string(), name: R(100), email: Email, password: Pass, role: z.enum(['president', 'vice']).default('president') }))
    if (!o.setupKey || sha(b.key.trim()) !== sha(o.setupKey)) fail(403, 'That setup key is wrong.')
    const pass = hash(b.password)
    const u = await db.tx(async q => {
      await q.all('select pg_advisory_xact_lock(1)')
      if (await q.one('select 1 from users limit 1')) fail(409, 'The club is already set up.')
      return insert(q, 'users', { name: b.name, email: b.email, pass, role: b.role, title: b.role == 'vice' ? 'Vice President' : 'President', term: await setting0(q, 'term') })
    })
    await login(c, u.id); return c.json({ ok: true })
  })
  const setting0 = async (q: Q, k: string) => (await q.one('select value from settings where key=$1', [k]))?.value
  pub.post('/login', async c => {
    const b = await body(c, z.strictObject({ email: Email, password: Pass }))
    const here = `was:${ip(c)}:${b.email}`
    // a flood of wrong guesses from elsewhere can't lock out someone on a connection they've signed in from before
    if (await limited(db, `in:${ip(c)}:${b.email}`, 8) || await limited(db, 'in:' + b.email, 40) && !await db.one('select 1 from limits where key=$1 and until>now()', [sha(here)])) fail(429, 'Too many tries. Wait a minute.')
    const u = await db.one('select id,pass from users where lower(email)=$1 and active', [b.email])
    if (!check(b.password, u?.pass)) fail(401, 'That email and password don’t match.')
    await limited(db, here, 1, '30 days'); await login(c, u!.id); return c.json({ ok: true })
  })
  if (o.demo) pub.post('/demo', async c => { const b = await body(c, z.strictObject({ id: z.number() })); need(await db.one('select 1 from users where id=$1', [b.id])); await login(c, b.id); return c.json({ ok: true }) })
  const invited = (t: string) => db.one('select i.token,u.id,u.name,u.email,u.pass is not null known from invites i join users u on u.id=i.user_id where i.token=$1 and i.expires_at>now() and u.active', [sha(t)])
  pub.get('/invite/:t', async c => { const i = await invited(c.req.param('t')); return i ? c.json({ name: i.name, email: i.email, known: i.known }) : fail(404, 'This link has expired or was already used. Ask for a new one.') })
  pub.post('/invite/:t', async c => {
    await slow(c, 'inv', 20)
    const b = await body(c, z.strictObject({ password: Pass })), i = need(await invited(c.req.param('t')), 'This link'), pass = hash(b.password)
    await db.tx(async q => {
      if (!(await q.one('delete from invites where token=$1 returning 1 ok', [i.token]))) fail(409, 'This link was already used.')
      await q.all('update users set pass=$2 where id=$1', [i.id, pass]); await q.all('delete from sessions where user_id=$1', [i.id])
    })
    await login(c, i.id); return c.json({ ok: true })
  })
  /** Hidden parts of an event page are drafts, so they never leave the server. */
  const open = (e: Row) => { const { code, emails, ...reg } = e.reg ?? {}; return { ...e, reg: { ...reg, code: !!code }, page: { ...e.page, ...(e.page?.blocks ? { blocks: e.page.blocks.filter((b: Row) => !b.hidden) } : {}) } } }
  const PUB = `id,slug,title,summary,about,status,starts_at,ends_at,place,capacity,team_min,team_max,opens_at,closes_at,questions,days,page,reg,(select greatest(0,capacity-coalesce(sum(size),0))::int from entries n where n.event_id=events.id and status='confirmed') seats_left`
  /** What the homepage needs in one go: is a round open, and which event to show. */
  pub.get('/now', async c => {
    const s = (await db.one(`select ${kept('recruiting')} recruiting,${list(`select slug,title,summary,status,starts_at,place,team_min,team_max,opens_at,closes_at,seats_left from (select ${PUB} from events where status in('open','live')) e order by status='live' desc,starts_at limit 1`)} event`))!
    return c.json({ now: new Date(), recruiting: !!s.recruiting, event: dated(s.event, 'starts_at', 'opens_at', 'closes_at')[0] ?? null })
  })
  pub.get('/events', async c => c.json((await db.all(`select ${PUB} from events where status in('open','live') order by starts_at`)).map(open)))
  pub.get('/events/:slug', async c => {
    const e = need(await db.one(`select ${PUB} from events where slug=$1 and status in('approved','open','live','done','cancelled')`, [c.req.param('slug')]), 'That event'), full: Record<string, string[]> = {}
    // choices with only so many places say when they're gone, so nobody picks one just to be told no
    for (const x of (e.questions as Row[]).filter(x => x.limits && Object.keys(x.limits).length)) {
      const l = x.per == 'person' ? await db.all(`select a.answers->>$2 v from attendees a join entries n on n.id=a.entry_id where a.event_id=$1 and a.active and n.status<>'cancelled'`, [e.id, x.label]) : await db.all(`select answers->>$2 v from entries where event_id=$1 and status<>'cancelled'`, [e.id, x.label])
      const used: Record<string, number> = {}; for (const r of l) for (const v of String(r.v ?? '').split('\n')) used[v] = (used[v] ?? 0) + 1
      full[x.label] = Object.entries(x.limits as Record<string, number>).filter(([k, n]) => (used[k] ?? 0) >= n).map(([k]) => k)
    }
    return c.json({ ...open(e), full, now: new Date() })
  })
  pub.post('/events/:slug/register', async c => {
    // A whole campus can share one address, so this limit is high on purpose.
    await slow(c, 'reg', 600); await human(c)
    const b = await body(c, z.strictObject({ team_name: S(80).refine(v => !linky(v), 'Leave links out of the team name.'), people: z.array(z.strictObject({ name: Name(), email: Email, phone: S(30).optional(), answers: z.record(z.string(), S(2000)).optional() })).min(1).max(20), answers: z.record(z.string(), S(2000)), code: S(40).optional(), idem: z.uuid() }))
    const r = await db.tx(async q => {
      const e = need(await q.one(`select *, now() at_ from events where slug=$1 for update`, [c.req.param('slug')]), 'That event')
      let n = await q.one('select * from entries where event_id=$1 and idem=$2', [e.id, b.idem])
      if (!n) {
        if (e.status != 'open' || e.opens_at && e.at_ < e.opens_at) fail(409, 'Registration isn’t open yet.')
        if (e.closes_at && e.at_ > e.closes_at) fail(409, 'Registration has closed.')
        const size = b.people.length, mails = b.people.map(p => p.email)
        if (size < e.team_min || size > e.team_max) fail(400, e.team_max == 1 ? 'Register one person at a time.' : `Teams are ${e.team_min} to ${e.team_max} people.`)
        const r: Row = e.reg ?? {}, L = r.labels ?? {}
        if (r.code && (b.code ?? '').trim().toLowerCase() != r.code.trim().toLowerCase()) fail(400, b.code ? 'That invite code isn’t right.' : `Fill in the ${(r.words?.code_label || 'invite code').toLowerCase()}.`)
        if (r.domains?.length) for (const m of mails) { const d = m.split('@')[1]; if (!r.domains.some((x: string) => d == x || d.endsWith('.' + x))) fail(400, `Only ${r.domains.map((x: string) => '@' + x).join(' or ')} email addresses can register.`) }
        if (e.team_max > 1 && !b.team_name && r.team_name != 'optional') fail(400, `Give your ${(L.team || 'team name').toLowerCase().replace(/ name$/, '')} a name.`)
        for (const p of b.people) { const ph = (p.phone ?? '').trim(); if (r.phone == 'required' && !ph) fail(400, `${L.phone || 'Phone number'} (${p.name}) needs an answer.`); if (ph && r.phone && r.phone != 'off' && !SHAPE.phone[0].test(ph)) fail(400, `${L.phone || 'Phone number'} (${p.name}) needs a phone number.`) }
        if (new Set(mails).size < size) fail(400, 'Everyone needs their own email.')
        // person questions can depend on the team's answers, and team questions on anyone's
        const each = b.people.map(p => answersFor(e.questions, p.answers, 'person', p.name, b.answers)), all: Record<string, string> = {}
        for (const a of each) for (const [k, v] of Object.entries(a)) all[k] = all[k] ? all[k] + '\n' + v : v
        const answers = answersFor(e.questions, b.answers, 'team', '', all)
        for (const m of mails) if (await q.one('select 1 from attendees where event_id=$1 and lower(email)=$2 and active', [e.id, m])) fail(409, size > 1 ? 'Someone on this team is already registered for this event. Ask everyone to check their email for a ticket.' : 'You’re already registered for this event. Your ticket is in your email.')
        await places(q, e, answers, each)
        const used = (await q.one(`select coalesce(sum(size) filter(where status='confirmed'),0)::int c, count(*) filter(where status='confirmed')::int t, count(*) filter(where status='waitlisted')::int w, coalesce(sum(size) filter(where status='waitlisted'),0)::int wp from entries where event_id=$1`, [e.id]))!
        const mode = r.waitlist ?? 'auto', fits = used.c + size <= e.capacity && (!r.teams_max || used.t < r.teams_max)
        const status = mode != 'manual' && !used.w && fits ? 'confirmed' : 'waitlisted'
        if (status == 'waitlisted' && mode == 'off') fail(409, r.words?.full_heading || 'It’s full. Registration has closed.')
        if (status == 'waitlisted' && mode == 'auto' && r.waitlist_max != null && used.wp + size > r.waitlist_max) fail(409, 'It’s full, and so is the waiting list.')
        n = await insert(q, 'entries', { event_id: e.id, team_name: b.team_name, status, size, answers, idem: b.idem })
        for (const [i, p] of b.people.entries()) {
          const k = code(); await insert(q, 'attendees', { entry_id: n.id, event_id: e.id, name: p.name, email: p.email, phone: r.phone && r.phone != 'off' ? (p.phone ?? '').trim() : '', answers: each[i], code: k })
          await mail(q, { name: p.name, email: p.email, kind: 'ticket', ...letter(e, status == 'confirmed' ? 'ticket' : mode == 'manual' ? 'review' : 'waitlist', { name: p.name, ticket: `${o.site}/t/${k}`, team: b.team_name }) })
        }
      }
      return { status: n.status, review: n.status == 'waitlisted' && e.reg?.waitlist == 'manual', tickets: await q.all('select name,code from attendees where entry_id=$1 and active order by id', [n.id]) }
    })
    return c.json(r)
  })
  const ticket = async (q: Q, k: string) => need(await q.one(`select a.id,a.name,a.code,a.checked_in_at,a.active,a.entry_id,a.phone,a.answers,n.answers team_answers,n.status,n.team_name,n.size,e.id event_id,e.title,e.slug,e.starts_at,e.ends_at,e.place,e.days,e.status event_status,e.reg,e.questions,e.closes_at,e.team_max,
    exists(select 1 from feedback f where f.attendee_id=a.id) reviewed, (select code from certificates x where x.attendee_id=a.id and not revoked and not(x.kind='winner' and exists(select 1 from projects p join events e on e.id=p.event_id where p.entry_id=a.entry_id and p.award_pos is not null and (select count(*) from projects w where w.event_id=p.event_id and w.award_pos>=p.award_pos)>e.revealed)) order by x.kind='participant' desc limit 1) certificate
    from attendees a join entries n on n.id=a.entry_id join events e on e.id=a.event_id where a.code=$1`, [k.toUpperCase()]), 'That ticket')
  /** Until when someone can give their seat back: check-in, or a set number of hours before it starts. */
  const cancelBy = (t: Row) => t.reg?.cancel_hours != null && t.starts_at ? new Date(+new Date(t.starts_at) - t.reg.cancel_hours * 36e5) : null
  /** Whether someone can still change what they answered: the crew allows it, registration hasn't closed, and they haven't come in yet. */
  const editable = (t: Row) => !!t.reg?.edit && t.active && !t.checked_in_at && ['approved', 'open'].includes(t.event_status) && (!t.closes_at || Date.now() < +new Date(t.closes_at))
  pub.get('/ticket/:k', async c => {
    const { id, entry_id, event_id, reg, questions, closes_at, answers, team_answers, phone, team_max, ...t } = await opens(c, 'tk', () => ticket(db, c.req.param('k'))), by = cancelBy({ ...t, reg })
    return c.json({ ...t, cancel_by: by, can_cancel: !by || Date.now() < +by, can_edit: editable({ ...t, reg, closes_at }) })
  })
  // what someone answered, to change it from their ticket
  pub.get('/ticket/:k/answers', async c => {
    const t = await opens(c, 'tk', () => ticket(db, c.req.param('k'))), r = t.reg ?? {}
    return c.json({ can: editable(t), questions: t.questions, solo: t.team_max == 1, phone: r.phone ?? 'off', labels: r.labels ?? {}, mine: t.answers, ours: t.team_answers, my_phone: t.phone })
  })
  pub.put('/ticket/:k/answers', async c => {
    await slow(c, 'ans', 120); const b = await body(c, z.strictObject({ mine: z.record(z.string(), S(2000)), ours: z.record(z.string(), S(2000)), phone: S(30) }))
    await db.tx(async q => {
      const t = await ticket(q, c.req.param('k')); await q.one('select 1 from events where id=$1 for no key update', [t.event_id])
      if (!editable(t)) fail(409, 'Answers can’t be changed any more. Talk to the crew.')
      const r = t.reg ?? {}, ph = b.phone.trim(); if (r.phone == 'required' && !ph) fail(400, `${r.labels?.phone || 'Phone number'} needs an answer.`); if (ph && r.phone != 'off' && !SHAPE.phone[0].test(ph)) fail(400, `${r.labels?.phone || 'Phone number'} needs a phone number.`)
      const mine = answersFor(t.questions, b.mine, 'person', '', b.ours), ours = answersFor(t.questions, b.ours, 'team', '', mine), e = { id: t.event_id, questions: t.questions }
      await places(q, e, ours, [mine], { entry: t.entry_id, attendee: t.id })
      await q.all('update attendees set answers=$2,phone=$3 where id=$1', [t.id, JSON.stringify(mine), r.phone && r.phone != 'off' ? ph : ''])
      await q.all('update entries set answers=$2 where id=$1', [t.entry_id, JSON.stringify(ours)])
    }); return c.json({ ok: true })
  })
  // the event as a calendar file, one entry a day, with the ticket link inside
  pub.get('/ticket/:k/calendar.ics', async c => {
    const t = await opens(c, 'tk', () => ticket(db, c.req.param('k')))
    if (!t.starts_at || !t.active || t.status != 'confirmed' || t.event_status == 'cancelled') fail(409, 'There’s nothing to add to a calendar.')
    return c.body(calendar(t, `${o.site}/t/${t.code}`), 200, { 'Content-Type': 'text/calendar; charset=utf-8', 'Content-Disposition': 'inline; filename="hwi-event.ics"', 'Cache-Control': 'no-store' })
  })
  pub.post('/ticket/:k/cancel', async c => {
    await db.tx(async q => {
      const t = await ticket(q, c.req.param('k')); await q.one('select 1 from events where id=$1 for no key update', [t.event_id]) // one seat change at a time, without holding up the scanners
      if (t.checked_in_at || !['approved', 'open'].includes(t.event_status)) fail(409, 'It’s too late to give this seat back. Tell someone at the desk.')
      const by = cancelBy(t); if (by && Date.now() >= +by) fail(409, 'Seats can’t be given back this close to the start. Tell the crew.')
      if (!(await q.one('update attendees set active=false where id=$1 and active and checked_in_at is null returning id', [t.id]))) return
      await q.all(`update entries set size=greatest(1,size-1), status=case when exists(select 1 from attendees where entry_id=$1 and active) then status else 'cancelled' end where id=$1`, [t.entry_id])
      await promote(q, t.event_id, o.site)
    })
    return c.json({ ok: true })
  })
  pub.post('/ticket/:k/feedback', async c => {
    const b = await body(c, z.strictObject({ rating: z.number().int().min(1).max(5), good: S(2000), better: S(2000) })), t = await ticket(db, c.req.param('k'))
    if (!t.checked_in_at || !['live', 'done'].includes(t.event_status)) fail(409, 'Feedback opens once you’ve been to the event.')
    await db.all('insert into feedback(attendee_id,event_id,rating,good,better) values($1,$2,$3,$4,$5) on conflict(attendee_id) do update set rating=$3,good=$4,better=$5', [t.id, t.event_id, b.rating, b.good, b.better])
    return c.json({ ok: true })
  })
  pub.get('/verify/:k', async c => {
    const { cert, ...x } = await opens(c, 'vf', async () => (await db.one('select x.code,x.name,x.kind,x.note,x.issued_at,x.revoked,e.title,e.starts_at,e.ends_at,e.days,e.place,e.cert from certificates x join events e on e.id=x.event_id where x.code=$1', [c.req.param('k').toUpperCase().replace(/[\s-]/g, '')])) ?? fail(404, 'No certificate has this code. Check each letter and number against the paper.'))
    return c.json({ ...x, site: o.site, design: designFor(await setting('certificate'), cert) })
  })
  pub.get('/image/:v', async c => { const p = need(await db.one('select data,type from images where v=$1', [c.req.param('v')]), 'That picture'); return c.body(Uint8Array.from(atob(p.data), x => x.charCodeAt(0)), 200, { 'Content-Type': p.type, 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'public, max-age=31536000, immutable' }) })
  pub.get('/apply', async c => { const s = (await db.one(`select ${kept('recruiting')} open,${kept('form')} form,${list('select id,name from teams where active order by pos')} teams`))!; return c.json({ open: s.open ?? undefined, form: s.form ?? undefined, teams: s.teams }) })
  pub.post('/apply', async c => {
    await slow(c, 'apply', 60); await human(c)
    if (!(await setting('recruiting'))) fail(409, 'Recruitment is closed right now.')
    const b = await body(c, z.strictObject({ name: Name(), email: Email, year: R(40), course: R(100), first_team: R(40), second_team: Team, answers: z.record(z.string(), S(4000)), consent: z.literal(true, 'We need your OK to keep your application.') }))
    if (b.first_team == b.second_team) b.second_team = null
    const { consent, ...a } = b
    await db.tx(async q => {
      const answers = answersFor(await setting0(q, 'form'), b.answers), had = await q.one(`select name from applicants where lower(email)=$1 and stage not in('rejected','withdrawn')`, [b.email])
      // the answer on screen is the same either way, so nobody can find out who applied. The email tells the real person.
      if (had) { if (!(await limited(q, 'again:' + b.email, 1, '1 day'))) await mail(q, { name: had.name, email: b.email, kind: 'event', subject: 'We already have your application', body: `Hi ${had.name},\n\nSomeone just applied to join HWI SIST with this email, and we already had an application from you. Your first one still counts and nothing changed.\n\nIf you want to change something in it, reply to this email.` }); return }
      const r = await insert(q, 'applicants', { ...a, answers }); await log(q, null, 'A new application arrived', 'applicant', r.id)
    })
    return c.json({ ok: true })
  })

  publicDay(pub, db, o, { slow, calm, human, opens })
  pub.all('*', () => fail(404, 'Not found.'))
  api.route('/public', pub)

  // ---------- signed in
  api.use('*', async (c, next) => {
    const t = getCookie(c, 'hwi')
    const u = t && await db.one(`select u.id,u.name,u.email,u.role,u.team,u.title,u.bio,u.late,u.ask,(select v from photos where user_id=u.id) photo,u.link,u.socials,u.publish,u.welcomed_at is not null welcomed,u.term,r.rank,r.all_teams,r.caps from sessions s join users u on u.id=s.user_id join roles r on r.id=u.role where s.token=$1 and s.expires_at>now() and u.active`, [sha(t)])
    if (!u) fail(401, 'Sign in to continue.')
    c.set('u', u as User); await next()
  })
  api.post('/logout', async c => { await db.all('delete from sessions where token=$1', [sha(getCookie(c, 'hwi')!)]); deleteCookie(c, 'hwi', { path: '/' }); return c.json({ ok: true }) })
  /** A list only some may see. Anyone else gets an empty one, and the database isn't even asked. */
  const only = (ok: boolean, sql: string) => ok ? list(sql) : `'[]'::json`
  api.get('/me', async c => {
    const u = c.var.u, v = can(u, 'club.view'), r = (await db.one(`select ${kept('term')} term,${kept('fast')} fast,${list('select * from teams order by pos,id')} teams,${list('select id,name,rank from roles order by rank,name')} roles,
      ${only(v, 'select u.id,u.name,u.team,u.title,u.role,r.rank from users u join roles r on r.id=u.role where u.active order by u.name')} people,${only(v, `select id,title,status from events where status not in('cancelled') order by id desc limit 100`)} events`))!
    return c.json({ me: u, demo: !!o.demo, email: !!o.send, fast: r.fast === true, term: r.term ?? undefined, caps: CAPS, teams: r.teams, roles: r.roles, people: v ? r.people : [{ id: u.id, name: u.name, team: u.team, title: u.title }], events: r.events })
  })

  // the first-time welcome, seen once per person on any device
  api.post('/welcome', async c => { await db.all('update users set welcomed_at=coalesce(welcomed_at,now()) where id=$1', [c.var.u.id]); return c.json({ ok: true }) })

  const APPL = `(a.interviewer=$1 or ($2 and ($3 or a.first_team=$4 or a.second_team=$4)))`
  const applArgs = (u: User) => [u.id, can(u, 'recruit.view'), u.all_teams, u.team]
  // everything waiting on one person, asked in one go: each part is there only if their role may see it
  api.get('/today', async c => {
    const u = c.var.u, v = can(u, 'club.view'), one = (ok: boolean, sql: string) => ok ? `(${sql})` : '0'
    const r = (await db.one(`with who as (select $1::int,$2::boolean,$3::boolean,$4::text,$5::boolean,$6::boolean)
      select ${list(`select id,title,status,priority,team,due,checks,event_id from tasks where assignee=$1 and status<>'done' and not ${held(true)} order by due nulls last, case priority when 'high' then 0 when 'normal' then 1 else 2 end, id`)} tasks,
      ${only(can(u, 'events.approve'), `select 'event' kind,id,title from events where status='proposed' order by id`)} w1,
      ${only(can(u, 'money.approve'), `select 'money' kind,id,title from money where status='pending' and ($5 or created_by is distinct from $1) order by id`)} w2,
      ${only(can(u, 'recruit.decide'), `select 'applicant' kind,id,name title from applicants where stage='proposed' order by id`)} w3,
      ${only(can(u, 'tasks.manage'), `select 'task' kind,id,title from tasks where status='review' and ($3 or team=$4) and assignee is distinct from $1 and not ${held(true)} order by id`)} w4,
      ${only(can(u, 'events.approve'), `select case when p.closed then 'decide' else 'voted' end kind,e.id,e.title from events e join polls p on p.event_id=e.id where e.status='draft' and p.yes+p.no>=case when p.closed then ${FEW} else greatest(${FEW},${VOTERS}) end order by e.id`)} w6,
      ${only(can(u, 'post.write') && (u.all_teams || u.team == 'content'), `select 'content' kind,id,title from content where stage='review' and not exists(select 1 from events e where e.id=event_id and e.status='cancelled') order by post_at nulls last,id`)} w5,
      ${only(v, `select e.id,e.title from events e where e.status='draft' and not exists(select 1 from polls p where p.event_id=e.id and p.closed) and not exists(select 1 from voted v where v.event_id=e.id and v.user_id=$1) order by e.id`)} votes,
      ${one(can(u, 'recruit.view'), `select count(*)::int from applicants a where stage='new' and ${APPL}`)} applications,
      ${one(can(u, 'outbox.send'), `select count(*)::int from outbox where status='waiting'${can(u, 'people.manage') ? '' : " and kind='message'"}`)} messages,
      ${list(`select id,name,interview_at,interview_place from applicants where interviewer=$1 and stage='interview' order by interview_at`)} interviews,
      ${list(`select e.id,e.title,e.starts_at,e.place,e.status,c.job from event_crew c join events e on e.id=c.event_id where c.user_id=$1 and e.status in('approved','open','live') order by e.starts_at nulls last`)} shifts,
      ${only(v, `select id,title,starts_at,place,team,leads from meetings where starts_at>now()-interval '2 hours' and (case when jsonb_array_length(invited)>0 then invited @> to_jsonb($1::int) else ($3 or $4 is null or team is null or team=$4) and (not leads or $6) end) order by starts_at limit 5`)} meetings,
      ${only(v, `select p.*,u.name by_name from posts p left join users u on u.id=p.created_by where ($3 or $4 is null or p.team is null or p.team=$4) order by pinned desc,id desc limit 4`)} posts,
      ${only(v, EVENT + ` where e.status in('approved','open','live') order by e.status='live' desc, e.starts_at nulls last limit 1`)} event`, [...applArgs(u), top(u), u.rank <= 3]))!
    const e = whole(r.event)[0]
    return c.json({
      tasks: r.tasks, waiting: [...r.w1, ...r.w6, ...r.w2, ...r.w3, ...r.w4, ...r.w5],
      // ideas they haven't voted on yet
      votes: r.votes, applications: r.applications, messages: r.messages, interviews: dated(r.interviews, 'interview_at'), shifts: dated(r.shifts, 'starts_at'),
      meetings: dated(r.meetings, 'starts_at'), posts: dated(r.posts, 'created_at'), event: e ? { ...e, gaps: gaps(e) } : null,
    })
  })
  // everything from here needs club.view, except a volunteer's own shifts, tasks and profile
  const club = (c: C) => { must(c.var.u, 'club.view'); return c.var.u }
  const mayMeet = (u: User) => top(u) ? 'true' : `(x.created_by=${Number(u.id)} or case when jsonb_array_length(x.invited)>0 then x.invited @> to_jsonb(${Number(u.id)}::int) else not x.leads or ${u.rank <= 3} end)`
  api.get('/search', async c => {
    const u = club(c), s = '%' + (c.req.query('q') ?? '').slice(0, 60).replace(/[%_\\]/g, '\\$&') + '%'
    // asked on every pause in typing, so it's one question
    const r = (await db.one(`select ${[
      `select 'Task' kind,'/app/work?task='||id href,title from tasks where title ilike $1 order by id desc limit 6`,
      `select 'Event' kind,'/app/events/'||id href,title from events where title ilike $1 order by id desc limit 6`,
      `select 'Person' kind,'/app/people?person='||id href,name title from users where active and name ilike $1 order by name limit 6`,
      `select 'Meeting' kind,'/app/work/meetings?meeting='||id href,title from meetings x where title ilike $1 and ${mayMeet(u)} order by id desc limit 4`,
      `select 'Library' kind,'/app/club/library' href,title from library where title ilike $1 order by id desc limit 4`,
      ...(can(u, 'recruit.view') ? [`select 'Applicant' kind,'/app/people/recruiting?applicant='||id href,name title from applicants a where ${APPL.replace(/\$(\d)/g, (_, n) => '$' + (Number(n) + 1))} and name ilike $1 limit 5`] : []),
    ].map((q, i) => list(q) + ' r' + i)}`, can(u, 'recruit.view') ? [s, ...applArgs(u)] : [s]))!
    return c.json(Object.values(r).flat())
  })
  api.get('/calendar', async c => {
    const u = club(c), r = z.object({ from: z.iso.datetime(), to: z.iso.datetime() }).safeParse(c.req.query())
    if (!r.success) return fail(400, 'Pick a month.')
    const l = (await db.one(`select ${[
      // a multi-day event shows on each of its days
      `select * from (select 'event' kind,e.id,e.title||case when jsonb_array_length(e.days)>1 then ', '||coalesce(nullif(d->>'label',''),'day '||x.n) else '' end title,coalesce((d->>'starts_at')::timestamptz,e.starts_at) at,e.team
        from events e cross join lateral jsonb_array_elements(case when jsonb_array_length(e.days)>0 then e.days else '[{}]'::jsonb end) with ordinality x(d,n) where e.status not in('cancelled','draft')) v where at>=$1::timestamptz and at<$2::timestamptz`,
      `select 'meeting' kind,id,title,starts_at as at,team from meetings where starts_at>=$1::timestamptz and starts_at<$2::timestamptz and (case when jsonb_array_length(invited)>0 then invited @> to_jsonb($4::int) else not leads or $3 end)`,
      `select 'task' kind,id,title,due as at,team from tasks where status<>'done' and assignee=$4 and due>=$5 and due<=$6 and not ${held(true)}`,
      `select 'interview' kind,id,name title,interview_at as at,first_team team from applicants where interviewer=$4 and stage='interview' and interview_at>=$1::timestamptz and interview_at<$2::timestamptz`,
      `select 'content' kind,id,title,post_at as at,'content' team from content where post_at>=$1::timestamptz and post_at<$2::timestamptz and not exists(select 1 from events e where e.id=event_id and e.status='cancelled')`,
    ].map((q, i) => list(q) + ' l' + i)}`, [r.data.from, r.data.to, u.rank <= 3, u.id, r.data.from.slice(0, 10), r.data.to.slice(0, 10)]))!
    // a task's day is only a day, so it stays the way it's written
    return c.json(Object.values(l).flatMap((x: Row[]) => x[0]?.kind == 'task' ? x : dated(x, 'at')))
  })

  // ---------- tasks
  const Task = z.strictObject({ title: R(), notes: S(5000), status: z.enum(['todo', 'doing', 'review', 'done']), priority: z.enum(['low', 'normal', 'high']), team: Team, assignee: Id, due: z.iso.date().nullable(), checks: z.array(z.strictObject({ t: R(), d: z.boolean() })).max(50), event_id: Id, meeting_id: Id, approval: z.boolean() }).partial()
  const runsTask = (u: User, t: Row) => can(u, 'tasks.manage') && inTeam(u, t.team)
  const seeTask = async (u: User, id: number) => { const t = need(await db.one('select * from tasks where id=$1', [id]), 'That task'); if (!can(u, 'club.view') && t.assignee !== u.id) fail(403, 'That task isn’t yours.'); return t }
  /** The Work board. With ?event= it's everything on that event, including what's still waiting for its approval. */
  api.get('/tasks', async c => { const on = Number(c.req.query('event')) || null; return c.json(await db.all(`select t.*,u.name who,e.title event,(select count(*)::int from comments c where c.kind='task' and c.ref=t.id) talk from (select * from tasks where case when $3::int is null then not ${held()} else event_id=$3 end) t left join users u on u.id=t.assignee left join events e on e.id=t.event_id where ($1 or t.assignee=$2) and ($3::int is not null or t.status<>'done' or t.done_at>now()-interval '60 days') order by due nulls last,t.id desc`, [can(c.var.u, 'club.view'), c.var.u.id, on])) })
  api.post('/tasks', async c => {
    const u = club(c), b = await body(c, Task); if (!b.title) fail(400, 'title: This can’t be empty.')
    if (!runsTask(u, b)) { if (b.assignee !== u.id) fail(403, 'You can add tasks for yourself. A lead can assign them to others.'); if (b.team && b.team !== u.team) mustTeam(u, b.team) }
    const t = await insert(db, 'tasks', { ...b, created_by: u.id, ...(b.status == 'done' ? { done_at: new Date() } : {}) }); await log(db, u, `Added the task “${t.title}”`, 'task', t.id); return c.json(t)
  })
  api.get('/tasks/:id', async c => { const t = await seeTask(c.var.u, num(c)); return c.json({ ...t, can: runsTask(c.var.u, t) || t.created_by === c.var.u.id && (!t.assignee || t.assignee === c.var.u.id), mine: t.assignee === c.var.u.id, comments: await db.all(`select c.id,c.user_id,c.body,c.created_at,u.name from comments c join users u on u.id=c.user_id where kind='task' and ref=$1 order by c.id`, [t.id]) }) })
  api.patch('/tasks/:id', async c => {
    const u = c.var.u, t = await seeTask(u, num(c)), b = await body(c, Task), boss = runsTask(u, t)
    if (!boss) {
      const own = t.created_by === u.id && (!t.assignee || t.assignee === u.id)
      if (t.assignee !== u.id && !own) fail(403, 'Only the person doing it or their lead can change this.')
      if (Object.keys(b).some(k => !(own ? ['title', 'notes', 'status', 'priority', 'due', 'checks', 'event_id'] : ['status', 'checks']).includes(k))) fail(403, 'You can move this task and tick its steps. A lead changes the rest.')
    } else if ('team' in b) mustTeam(u, b.team)
    const r = await update(db, 'tasks', t.id, { ...b, ...(b.status && b.status != t.status ? { done_at: b.status == 'done' ? new Date() : null } : {}) })
    if (b.status && b.status != t.status) await log(db, u, b.status == 'done' ? `Finished “${t.title}”` : `Moved “${t.title}”`, 'task', t.id)
    return c.json(r)
  })
  api.delete('/tasks/:id', async c => { const u = c.var.u, t = await seeTask(u, num(c)); if (!runsTask(u, t) && !(t.created_by === u.id && t.assignee === u.id)) fail(403, 'Only a lead can delete this.'); await db.tx(async q => { await q.all(`delete from comments where kind='task' and ref=$1`, [t.id]); await q.all('delete from tasks where id=$1', [t.id]); await log(q, u, `Deleted the task “${t.title}”`, 'task') }); return c.json({ ok: true }) })
  api.post('/tasks/:id/comments', async c => { const t = await seeTask(c.var.u, num(c)), b = await body(c, z.strictObject({ body: R(2000) })); return c.json(await insert(db, 'comments', { kind: 'task', ref: t.id, user_id: c.var.u.id, body: b.body })) })

  api.delete('/tasks/:id/comments/:c', async c => { const u = c.var.u, t = await seeTask(u, num(c)); need(await db.one(`delete from comments where id=$1 and kind='task' and ref=$2 and (user_id=$3 or $4) returning id`, [num(c, 'c'), t.id, u.id, runsTask(u, t)]), 'A comment you can remove'); return c.json({ ok: true }) })

  // ---------- simple lists that all work the same way
  /** Meetings by invitation, and those for leads, show only to the people they're for, whoever wrote them down, and the president and vice president. */
  const simple = (path: string, table: string, what: string, s: z.ZodObject<any>, cap: string, order: string, readCap = 'club.view', scoped = true, sees?: (u: User) => string) => {
    api.get(`/${path}`, async c => { must(c.var.u, readCap); return c.json(await db.all(`select x.*,u.name by_name from ${table} x left join users u on u.id=x.created_by ${sees ? 'where ' + sees(c.var.u) : ''} order by ${order}`)) })
    api.post(`/${path}`, async c => { const u = c.var.u; must(u, cap); const b = await body(c, s) as Row; if (scoped && (b.team || cap != 'library.write')) mustTeam(u, b.team); const r = await insert(db, table, { ...b, created_by: u.id }); await log(db, u, `Added ${what} “${r.title ?? r.name}”`, path, r.id); return c.json(r) })
    const own = async (c: C) => { const u = c.var.u; must(u, cap); const r = need(await db.one(`select * from ${table} where id=$1`, [num(c)])); if (scoped && r.created_by !== u.id) mustTeam(u, r.team); return r }
    api.patch(`/${path}/:id`, async c => { const r = await own(c), b = await body(c, s.partial()) as Row; if (scoped && b.team && b.team !== r.team) mustTeam(c.var.u, b.team); if (scoped && b.team === null && r.team !== null) mustTeam(c.var.u, null); const n = await update(db, table, r.id, b); await log(db, c.var.u, `Changed ${what} “${r.title ?? r.name}”`, path, r.id); return c.json(n) })
    api.delete(`/${path}/:id`, async c => { const r = await own(c); await db.all(`delete from ${table} where id=$1`, [r.id]); await log(db, c.var.u, `Removed ${what} “${r.title ?? r.name}”`, path); return c.json({ ok: true }) })
  }
  simple('posts', 'posts', 'the announcement', z.strictObject({ title: R(), body: S(5000), team: Team, pinned: z.boolean() }), 'post.write', 'x.pinned desc,x.id desc')
  simple('meetings', 'meetings', 'the meeting', z.strictObject({ title: R(), starts_at: When.refine(v => v, 'Pick a date and time.'), place: S(), team: Team, leads: z.boolean(), invited: z.array(z.number().int()).max(500), agenda: S(5000), minutes: S(20000), present: z.array(z.number().int()).max(500) }).partial({ minutes: true, present: true, leads: true, invited: true }), 'meetings.manage', 'x.starts_at desc', 'club.view', true, mayMeet)
  // the invitees' addresses, only for whoever runs meetings, to fill the Google Calendar invite
  api.get('/meetings/:id/emails', async c => { must(c.var.u, 'meetings.manage'); const m = need(await db.one('select invited from meetings where id=$1', [num(c)])); return c.json((await db.all('select email from users where active and id=any($1::int[])', [m.invited])).map(r => r.email)) })
  simple('library', 'library', 'to the library:', z.strictObject({ title: R(), url: Link.refine(v => v, 'Add the link.'), kind: R(40), team: Team, note: S(1000) }), 'library.write', 'x.kind,x.title')
  simple('handover', 'handover', 'the handover note', z.strictObject({ title: R(), term: R(20), team: Team, does: S(5000), lives: S(5000), unfinished: S(5000) }), 'library.write', 'x.term desc,x.title')
  simple('sponsors', 'sponsors', 'the sponsor', z.strictObject({ name: R(), contact: S(), stage: z.enum(['idea', 'contacted', 'talking', 'agreed', 'received', 'declined']), amount: z.number().int().min(0).max(1e9), next_step: S(), note: S(5000), owner: Id }), 'sponsors.manage', 'x.id desc', 'sponsors.manage', false)

  // ---------- events
  const Ev = z.strictObject({ title: R(120), summary: S(240), about: S(10000), pitch: S(5000), team: Team, lead_id: Id, starts_at: When, ends_at: When, place: S(), capacity: z.number().int().min(0).max(20000), team_min: z.number().int().min(1).max(20), team_max: z.number().int().min(1).max(20), opens_at: When, closes_at: When, questions: Questions, learned: S(10000), days: z.array(Day).max(30), page: Page, reg: Reg, remind: z.boolean(), checklist: z.boolean() }).partial()
  /** With days listed, the event starts with the first and ends with the last. */
  const slugFor = (t: string) => (t.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 50) || 'event') + '-' + code(4).toLowerCase()
  const span = (b: Row) => {
    if (!b.days?.length) return
    const d = [...b.days].sort((x, y) => +new Date(x.starts_at) - +new Date(y.starts_at))
    for (const [i, x] of d.entries()) if (+new Date(x.ends_at) <= +new Date(x.starts_at)) fail(400, `${x.label || 'Day ' + (i + 1)} has to end after it starts.`)
    b.days = d; b.starts_at = d[0].starts_at; b.ends_at = d.map(x => x.ends_at).reduce((m, x) => +new Date(x) > +new Date(m) ? x : m)
  }
  /** Adds the club's checklist as tasks, skipping any the event already has. Each is due a set number of days before (or after) the event. */
  const checklist = async (q: Q, e: Row, u: User, only?: string[], part = (_: Row) => true) => {
    const pick = only && new Set(only.map(t => t.toLowerCase())), list: Row[] = ((await setting0(q, 'checklist')) ?? []).filter((i: Row) => (!pick || pick.has(i.title.toLowerCase())) && part(i)), have = new Set((await q.all('select lower(title) t from tasks where event_id=$1', [e.id])).map(r => r.t))
    const teams = new Set((await q.all('select id from teams where active')).map(t => t.id)); let n = 0
    for (const i of list) if (!have.has(i.title.toLowerCase())) {
      await insert(q, 'tasks', { title: i.title, notes: i.notes ?? '', team: teams.has(i.team) ? i.team : e.team, assignee: e.lead_id, due: dueFor(e, i.before), before: i.before, checks: (i.steps ?? []).map((t: string) => ({ t, d: false })), approval: !!i.approval, event_id: e.id, created_by: u.id }); n++
    }
    return n
  }
  /** Which day of the event it is in India today: the first day before it starts, the last once it's over. */
  const today = (e: Row) => { if (!e.days?.length) return 0; const t = ist(new Date()), i = e.days.findIndex((d: Row) => ist(d.starts_at) <= t && t <= ist(d.ends_at)); return i >= 0 ? i : t < ist(e.days[0].starts_at) ? 0 : e.days.length - 1 }
  const dayOf = (e: Row, v: unknown) => v == null || v === '' ? today(e) : Number.isInteger(Number(v)) && Number(v) >= 0 && Number(v) < Math.max(1, e.days.length) ? Number(v) : fail(400, 'That day isn’t part of this event.')
  const order = (e: Row) => {
    const t = (v: any) => v ? +new Date(v) : null
    if (t(e.ends_at) && t(e.starts_at) && t(e.ends_at)! <= t(e.starts_at)!) fail(400, 'The event has to end after it starts.')
    if (t(e.closes_at) && t(e.opens_at) && t(e.closes_at)! <= t(e.opens_at)!) fail(400, 'Registration has to close after it opens.')
    if ((e.team_max ?? 1) < (e.team_min ?? 1)) fail(400, 'The biggest team can’t be smaller than the smallest.')
  }
  const crewOn = async (u: User, id: number) => !!(await db.one('select 1 from event_crew where event_id=$1 and user_id=$2', [id, u.id]))
  // every scan asks this, so the event and whether they're on its crew come in one question
  const door = async (c: C) => { const { on_, ...e } = need(await db.one(`with z as (${EVENT} where e.id=$1) select z.*,exists(select 1 from event_crew where event_id=$1 and user_id=$2) on_ from z`, [num(c), c.var.u.id]), 'That event'); if (!runs(c.var.u, e) && !on_) fail(403, 'You’re not on the crew for this event.'); return e as Row }
  const boss = async (c: C) => { const e = await event(db, num(c)); if (!runs(c.var.u, e)) fail(403, 'Only the people running this event can do that.'); return e }
  api.get('/events', async c => c.json((await db.all(`with z as (${EVENT} where $1 or exists(select 1 from event_crew c where c.event_id=e.id and c.user_id=$2))
    select z.*,$1 and z.status='draft' and not z.vote_ended and not exists(select 1 from voted v where v.event_id=z.id and v.user_id=$2) to_vote,
    coalesce((select p.yes+p.no from polls p where p.event_id=z.id),0) votes,${VOTERS} voters from z order by z.starts_at desc nulls first,z.id desc`, [can(c.var.u, 'club.view'), c.var.u.id])).map(e => ({ ...e, gaps: gaps(e) }))))
  api.post('/events', async c => {
    const u = c.var.u; must(u, 'events.propose'); const b = await body(c, Ev); if (!b.title) fail(400, 'title: This can’t be empty.'); span(b); order(b)
    if (b.team) mustTeam(u, b.team)
    return c.json(await db.tx(async q => {
      const e = await insert(q, 'events', { ...b, team: b.team ?? u.team, slug: slugFor(b.title!), lead_id: b.lead_id ?? u.id, created_by: u.id })
      await log(q, u, `Proposed the event “${e.title}”`, 'event', e.id); return e
    }))
  })
  /** A new draft with the same page, form, seats and crew jobs, but no dates and nobody registered. */
  api.post('/events/:id/copy', async c => {
    const u = club(c); must(u, 'events.propose'); const e = await event(db, num(c)), team = inTeam(u, e.team) ? e.team : u.team
    const { title, summary, about, pitch, place, capacity, team_min, team_max, questions, page, reg } = e
    return c.json(await db.tx(async q => {
      const n = await insert(q, 'events', { title: (title + ' (copy)').slice(0, 120), summary, about, pitch, place, capacity, team_min, team_max, questions, page, reg, team, slug: slugFor(title), lead_id: u.id, created_by: u.id })
      await q.all('insert into items(event_id,name,kind,each,stock,ask) select $2,name,kind,each,stock,ask from items where event_id=$1 order by id', [e.id, n.id])
      await log(q, u, `Copied “${e.title}” into a new draft`, 'event', n.id); return n
    }))
  })
  /** The club checklist as it would land on this event: which are already here, and when each would be due. */
  api.get('/events/:id/checklist', async c => {
    const e = await boss(c), have = new Set((await db.all('select lower(title) t from tasks where event_id=$1', [e.id])).map(r => r.t))
    return c.json(((await setting('checklist')) ?? []).map((i: Row) => ({ title: i.title, team: i.team, notes: i.notes ?? '', before: i.before, approval: !!i.approval, due: dueFor(e, i.before), have: have.has(i.title.toLowerCase()) })))
  })
  /** Adds the checklist, or only the titles picked. Anything the event already has is skipped. Picking before the approval settles it: nothing else joins later. */
  api.post('/events/:id/checklist', async c => {
    const e = await boss(c), b = z.strictObject({ titles: z.array(R(200)).max(60).optional() }).safeParse(await c.req.json().catch(() => ({}))).data ?? fail(400, 'Pick from the checklist.'), n = await db.tx(async q => { const n = await checklist(q, e, c.var.u, b.titles); if (['draft', 'proposed'].includes(e.status)) await q.all('update events set checklist=false where id=$1', [e.id]); if (n) await log(q, c.var.u, `Added the checklist to “${e.title}”`, 'event', e.id); return n }); return c.json({ added: n })
  })
  /** Writes to the people registered. Ticket holders get their ticket link at the bottom. */
  api.post('/events/:id/message', async c => {
    const e = await boss(c), b = await body(c, z.strictObject({ to: z.enum(['seated', 'waiting', 'came', 'missed', 'everyone']), subject: R(150), body: R(5000), q: S(200).optional(), is: S(200).optional(), entries: z.array(z.number().int()).max(2000).optional() }))
    const who = { seated: `n.status='confirmed'`, waiting: `n.status='waitlisted'`, came: 'a.checked_in_at is not null', missed: `n.status='confirmed' and a.checked_in_at is null`, everyone: `n.status<>'cancelled'` }[b.to]
    const n = await db.tx(async q => {
      // narrowed down by an answer (theirs or their team's), or to registrations picked by hand
      const l = (await q.all(`select a.name,a.email,a.code,n.status,n.id entry,n.team_name,a.answers->>$2 mine,n.answers->>$2 ours from attendees a join entries n on n.id=a.entry_id where a.event_id=$1 and a.active and ${who}`, [e.id, b.q ?? '']))
        .filter(a => (!b.q || String(a.mine ?? a.ours ?? '').split('\n').includes(b.is ?? '') || (!b.is && !!(a.mine ?? a.ours))) && (!b.entries || b.entries.includes(a.entry)))
      for (const a of l) { const fill = (t: string) => t.replace(/\{name\}/g, a.name).replace(/\{team\}/g, a.team_name).replace(/\{event\}/g, e.title); await mail(q, { name: a.name, email: a.email, kind: 'event', subject: `${e.title}: ${fill(b.subject)}`, body: `${/\{name\}/.test(b.body) ? '' : `Hi ${a.name},\n\n`}${fill(b.body)}${a.status == 'confirmed' ? `\n\nYour ticket: ${o.site}/t/${a.code}` : ''}` }) }
      await log(q, c.var.u, `Wrote to ${l.length} people registered for “${e.title}”`, 'event', e.id); return l.length
    }); return c.json({ sent: n })
  })
  api.get('/events/:id', async c => {
    const u = c.var.u, e = await event(db, num(c)), run = runs(u, e), on = await db.all('select c.user_id,c.job,u.name from event_crew c join users u on u.id=c.user_id where event_id=$1 order by u.name', [e.id]), crew = on.some(x => x.user_id === u.id); if (!can(u, 'club.view') && !crew) fail(403, 'You’re not on the crew for this event.')
    return c.json({ ...e, gaps: gaps(e), needs: needs(e), left: e.status == 'proposed' ? (await db.one(`select count(*)::int n from tasks where event_id=$1 and approval and status<>'done'`, [e.id]))!.n : 0, can: { run, door: run || crew, approve: can(u, 'events.approve'), certify: can(u, 'certificates.issue') }, any: can(u, 'override') && run ? Object.keys(MOVES).filter(s => s != e.status && (e.vote_ended || !['draft', 'cancelled'].includes(e.status) || ['draft', 'cancelled'].includes(s))) : [], moves: Object.entries(MOVES[e.status]).filter(([, cap]) => cap == 'events.manage' ? run : can(u, cap)).map(m => m[0]),
      crew: on })
  })
  api.patch('/events/:id', async c => {
    const u = c.var.u, id = num(c), e = await boss(c), b = await body(c, Ev); span(b); order({ ...e, ...b }); if ('team' in b && b.team !== e.team) mustTeam(u, b.team)
    await db.tx(async q => {
      await q.one('select 1 from events where id=$1 for update', [id])
      const seats = (await event(q, id)).seats
      if (b.capacity != null && b.capacity < seats) fail(409, `${seats} people already have a seat, so it can’t go below that.`)
      const n = await update(q, 'events', id, b); if (['open', 'live'].includes(e.status) && (!n!.starts_at || !n!.place || !n!.summary)) fail(409, 'People have registered for this, so it needs a summary, date and place.')
      // checklist tasks keep their distance from the event when it moves, unless they're finished
      if ('starts_at' in b || 'ends_at' in b || 'days' in b) for (const t of await q.all(`select id,before from tasks where event_id=$1 and before is not null and status<>'done'`, [id])) await q.all('update tasks set due=$2 where id=$1', [t.id, dueFor(n!, t.before)])
      if ('starts_at' in b || 'ends_at' in b || 'days' in b) await follow(q, n!)
      if (b.capacity != null) await promote(q, id, o.site); await log(q, u, `Changed “${e.title}”`, 'event', id)
    })
    return c.json({ ok: true })
  })
  // ---------- voting on an idea. Votes are never logged, and the totals stay hidden until it ends, so nobody can work out who voted what by watching them move.
  const endVote = async (q: Q, id: number) => { await q.all('update polls set closed=true where event_id=$1', [id]); await q.all('delete from voted where event_id=$1', [id]) }
  const idea = async (q: Q, c: C) => { club(c); need(await q.one('select 1 from events where id=$1 for update', [num(c)]), 'That event'); return { e: await event(q, num(c)), p: await q.one('select * from polls where event_id=$1', [num(c)]) } }
  api.get('/events/:id/poll', async c => {
    const u = club(c), e = await event(db, num(c)), p = (await db.one(`select p.yes,p.no,p.closed,exists(select 1 from voted where event_id=$1 and user_id=$2) voted,${VOTERS} people from (select 1) x left join polls p on p.event_id=$1`, [e.id, u.id]))!, count = (p.yes ?? 0) + (p.no ?? 0), open = e.status == 'draft' && !p.closed, show = !open && count >= FEW
    return c.json({ open, count, few: FEW, voted: p.voted, can: can(u, 'events.approve') && e.status == 'draft', ...(show ? { yes: p.yes, no: p.no } : {}),
      of: Math.max(count, p.people) })
  })
  api.post('/events/:id/vote', async c => {
    const u = club(c), { yes } = await body(c, z.strictObject({ yes: z.boolean() }))
    await db.tx(async q => {
      const { e, p } = await idea(q, c); if (e.status != 'draft' || p?.closed) fail(409, 'Voting has ended on this one.')
      if (!(await q.one('insert into voted(event_id,user_id) values($1,$2) on conflict do nothing returning 1 ok', [e.id, u.id]))) fail(409, 'You’ve already voted. It can’t be changed, because nobody knows which vote is yours.')
      await q.all('insert into polls(event_id,yes,no) values($1,$2,$3) on conflict(event_id) do update set yes=polls.yes+$2,no=polls.no+$3', [e.id, yes ? 1 : 0, yes ? 0 : 1])
    }); return c.json({ ok: true })
  })
  api.post('/events/:id/poll', async c => {
    const u = club(c), { to } = await body(c, z.strictObject({ to: z.enum(['end', 'again']) }))
    await db.tx(async q => {
      const { e, p } = await idea(q, c); must(u, 'events.approve')
      if (e.status != 'draft') fail(409, 'This idea has already moved on.')
      if (to == 'end') { if (p?.closed) return; if (!p || p.yes + p.no < FEW) fail(409, `Wait for at least ${FEW} votes. With fewer, people could guess who said what.`); await endVote(q, e.id) }
      // starting again throws the old votes away: adding to an ended vote would show exactly what the new ones were
      else { if (p && !p.closed) fail(409, 'Voting is still going.'); await q.all('delete from polls where event_id=$1', [e.id]); await q.all('delete from voted where event_id=$1', [e.id]) }
      await log(q, u, `${to == 'end' ? 'Ended' : 'Restarted'} the vote on “${e.title}”`, 'event', e.id)
    }); return c.json({ ok: true })
  })
  api.post('/events/:id/move', async c => {
    const u = c.var.u, id = num(c), { to } = await body(c, z.strictObject({ to: z.enum(Object.keys(MOVES) as [string, ...string[]]) }))
    await db.tx(async q => {
      await q.one('select 1 from events where id=$1 for update', [id]); const e = await event(q, id), cap = MOVES[e.status][to]
      const skip = can(u, 'override') && runs(u, e) && to != e.status
      if (!cap && !skip) fail(409, 'This event has already moved on. Refresh to see where it is.')
      if (!skip && (cap == 'events.manage' ? !runs(u, e) : !can(u, cap))) fail(403, 'Your role can’t make that change.')
      // the crew votes on the idea, the board sees the result and decides, it goes for approval, and only then does its work begin. Nobody can skip the vote.
      const ahead = !['draft', 'cancelled'].includes(to), early = ['draft', 'proposed', 'cancelled'].includes(e.status)
      if (ahead && ['draft', 'cancelled'].includes(e.status) && !e.vote_ended) fail(409, `The crew votes on this first. Once at least ${FEW} people have voted, end the vote to see the result, then send it.`)
      if (ahead && early && !can(u, 'events.approve')) fail(403, 'Your role can’t make that change.')
      if (ahead && early && needs(e).length) fail(409, `Fill these in first: ${needs(e).join(', ').toLowerCase()}.`)
      const missing = gaps(e).filter(g => ['A one-line summary', 'A date', 'A place', 'Number of seats'].includes(g))
      if (['open', 'live'].includes(to) && missing.length) fail(409, `Still missing: ${missing.join(', ').toLowerCase()}.`)
      await q.all('update events set status=$2 where id=$1', [id, to])
      if (e.status == 'draft' && to != 'draft') await endVote(q, id)
      // an idea that comes back without a real result gets a fresh vote
      if (to == 'draft') await q.all(`delete from polls where event_id=$1 and closed and yes+no<${FEW}`, [id])
      // what approval needs is added when it's asked for; the rest of the checklist only once the event goes ahead
      if (e.checklist && to == 'proposed') await checklist(q, e, u, undefined, i => !!i.approval)
      if (e.checklist && early && ['approved', 'open', 'live'].includes(to)) { await checklist(q, e, u, undefined, i => e.status != 'proposed' || !i.approval); await q.all('update events set checklist=false where id=$1', [id]) }
      if (to == 'cancelled' && e.status != 'done') for (const a of await q.all('select name,email from attendees where event_id=$1 and active', [id])) await mail(q, { name: a.name, email: a.email, kind: 'event', subject: `Cancelled: ${e.title}`, body: `Hi ${a.name},\n\n${e.title} isn’t happening any more. We’re sorry. You don’t need to do anything.` })
      if (to == 'open') await promote(q, id, o.site)
      // an approved event gets its social media posts planned, for the Content Desk to fill in
      if (to == 'approved' && e.status == 'proposed') await plan(q, e, u)
      await log(q, u, `Moved “${e.title}” to ${to}`, 'event', id)
    })
    return c.json({ ok: true })
  })
  // everything that hangs off an event goes with it; its tasks and money stay, no longer tied to an event. Unfinished tasks of one that never went ahead go too, or they'd turn up in Work
  api.delete('/events/:id', async c => {
    const u = c.var.u; must(u, 'delete'); const e = await boss(c)
    await db.tx(async q => {
      await q.one('select 1 from events where id=$1 for no key update', [e.id])
      // posts that already went out stay as a record; the rest were only for this event
      await q.all(`delete from comments where kind='content' and ref in(select id from content where event_id=$1 and stage<>'posted')`, [e.id]); await q.all(`delete from content where event_id=$1 and stage<>'posted'`, [e.id])
      if (['draft', 'proposed', 'cancelled'].includes(e.status)) { await q.all(`delete from comments where kind='task' and ref in(select id from tasks where event_id=$1 and status<>'done')`, [e.id]); await q.all(`delete from tasks where event_id=$1 and status<>'done'`, [e.id]) }
      for (const t of ['tasks', 'money']) await q.all(`update ${t} set event_id=null where event_id=$1`, [e.id])
      for (const t of ['visits', 'feedback', 'certificates', 'attendees', 'entries', 'desk']) await q.all(`delete from ${t} where event_id=$1`, [e.id])
      await q.all('delete from events where id=$1', [e.id]); await log(q, u, `Deleted the event “${e.title}” and its ${e.seats} registrations`, 'event')
    }); return c.json({ ok: true })
  })
  api.put('/events/:id/crew', async c => {
    const e = await boss(c), b = await body(c, z.array(z.strictObject({ user_id: z.number().int().positive(), job: S(80) })).max(300))
    await db.tx(async q => { await q.all('delete from event_crew where event_id=$1', [e.id]); for (const m of new Map(b.map(x => [x.user_id, x])).values()) await insert(q, 'event_crew', { event_id: e.id, ...m }); await log(q, c.var.u, `Set the crew for “${e.title}”`, 'event', e.id) }); return c.json({ ok: true })
  })
  const entries = (id: number) => db.all(`select n.id,n.team_name,n.status,n.size,n.answers,n.created_at,(select json_agg(json_build_object('id',a.id,'name',a.name,'email',a.email,'phone',a.phone,'in',a.checked_in_at,'answers',a.answers) order by a.id) from attendees a where a.entry_id=n.id and a.active) people from entries n where event_id=$1 order by case status when 'confirmed' then 0 when 'waitlisted' then 1 else 2 end,n.id`, [id])
  api.get('/events/:id/entries', async c => c.json(await entries((await boss(c)).id)))
  api.post('/events/:id/entries/:entry/cancel', async c => {
    const e = await boss(c); await db.tx(async q => {
      await q.one('select 1 from events where id=$1 for no key update', [e.id])
      if (await q.one('select 1 from attendees where entry_id=$1 and checked_in_at is not null', [num(c, 'entry')])) fail(409, 'Someone here has already checked in.')
      need(await q.one(`update entries set status='cancelled' where id=$1 and event_id=$2 returning id`, [num(c, 'entry'), e.id])); await q.all('update attendees set active=false where entry_id=$1', [num(c, 'entry')]); await promote(q, e.id, o.site); await log(q, c.var.u, `Cancelled a registration for “${e.title}”`, 'event', e.id)
    }); return c.json({ ok: true })
  })
  /** For events where the crew picks people: a seat for someone waiting, if there's room. Past the seats needs Give them a seat. */
  api.post('/events/:id/entries/:entry/approve', async c => {
    const e = await boss(c), id = num(c, 'entry')
    await db.tx(async q => {
      await q.one('select 1 from events where id=$1 for no key update', [e.id])
      const n = need(await q.one('select * from entries where id=$1 and event_id=$2', [id, e.id]), 'That registration'); if (n.status != 'waitlisted') fail(409, n.status == 'confirmed' ? 'They already have a seat.' : 'That registration was cancelled.')
      const u = (await q.one(`select coalesce(sum(size),0)::int c, count(*)::int t from entries where event_id=$1 and status='confirmed'`, [e.id]))!
      if (u.c + n.size > e.capacity || (e.reg?.teams_max && u.t >= e.reg.teams_max)) fail(409, 'There’s no room. Add seats first, or give them a seat anyway from More controls.')
      await q.all(`update entries set status='confirmed' where id=$1`, [id])
      for (const a of await q.all('select name,email,code from attendees where entry_id=$1 and active', [id])) await mail(q, { name: a.name, email: a.email, kind: 'ticket', ...letter(e, 'promoted', { name: a.name, ticket: `${o.site}/t/${a.code}`, team: n.team_name }) })
      await log(q, c.var.u, `Said yes to a registration for “${e.title}”`, 'event', e.id)
    }); return c.json({ ok: true })
  })
  /** Gives a seat even when the event is full, or brings a cancelled registration back. */
  api.post('/events/:id/entries/:entry/seat', async c => {
    must(c.var.u, 'override'); const e = await boss(c), id = num(c, 'entry')
    await db.tx(async q => {
      await q.one('select 1 from events where id=$1 for no key update', [e.id])
      const n = need(await q.one('select * from entries where id=$1 and event_id=$2', [id, e.id]), 'That registration'); if (n.status == 'confirmed') fail(409, 'They already have a seat.')
      if (n.status == 'cancelled') await q.all('update attendees set active=true where entry_id=$1', [id])
      await q.all(`update entries set status='confirmed',size=(select count(*) from attendees where entry_id=$1 and active) where id=$1`, [id])
      for (const a of await q.all('select name,email,code from attendees where entry_id=$1 and active', [id])) await mail(q, { name: a.name, email: a.email, kind: 'ticket', ...letter(e, 'promoted', { name: a.name, ticket: `${o.site}/t/${a.code}`, team: n.team_name }) })
      await log(q, c.var.u, `Gave a seat at “${e.title}” by hand`, 'event', e.id)
    }); return c.json({ ok: true })
  })
  api.patch('/events/:id/attendees/:a', async c => { const e = await boss(c), b = await body(c, z.strictObject({ name: R(100), email: Email, phone: S(30).optional() })); need(await db.one('update attendees set name=$3,email=$4,phone=coalesce($5,phone) where id=$1 and event_id=$2 returning id', [num(c, 'a'), e.id, b.name, b.email, b.phone ?? null]), 'That person'); await log(db, c.var.u, `Corrected someone’s details for “${e.title}”`, 'event', e.id); return c.json({ ok: true }) })
  api.delete('/events/:id/entries/:entry', async c => {
    must(c.var.u, 'delete'); const e = await boss(c), id = num(c, 'entry')
    await db.tx(async q => {
      await q.one('select 1 from events where id=$1 for no key update', [e.id]); need(await q.one('select 1 from entries where id=$1 and event_id=$2', [id, e.id]), 'That registration')
      for (const t of ['feedback', 'certificates']) await q.all(`delete from ${t} where attendee_id in(select id from attendees where entry_id=$1)`, [id])
      await q.all('delete from attendees where entry_id=$1', [id]); await q.all('delete from entries where id=$1', [id])
      await promote(q, e.id, o.site); await log(q, c.var.u, `Deleted a registration for “${e.title}”`, 'event', e.id)
    }); return c.json({ ok: true })
  })
  api.get('/events/:id/export.csv', async c => {
    const e = await boss(c), asked = e.questions.filter((q: any) => q.type != 'note'), qs = asked.filter((q: any) => q.per != 'person').map((q: any) => q.label) as string[], ps = asked.filter((q: any) => q.per == 'person').map((q: any) => q.label) as string[]
    // a leading = + - @ would run as a formula when the file is opened in a spreadsheet
    const cell = (v: any) => { let s = String(v ?? ''); if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; return `"${s.replaceAll('"', '""')}"` }
    const many = (v: any) => String(v ?? '').replaceAll('\n', ', ')
    // ?who= seated, waiting, cancelled or all; ?cols= the columns to keep, by name, in the order given
    const who = c.req.query('who') ?? 'all', pick = c.req.query('cols')?.split('|').filter(Boolean)
    const head = ['Team', 'Status', 'Name', 'Email', 'Phone', 'Checked in', 'Registered', ...ps, ...qs]
    const all = [head, ...(await entries(e.id)).filter(n => who == 'all' || n.status == ({ seated: 'confirmed', waiting: 'waitlisted', cancelled: 'cancelled' } as Row)[who]).flatMap(n => (n.people ?? []).map((p: any) => [n.team_name, n.status, p.name, p.email, p.phone ?? '', p.in ?? '', n.created_at, ...ps.map(q => many(p.answers?.[q])), ...qs.map(q => many(n.answers[q]))]))]
    const keep = pick ? pick.map(k => head.indexOf(k)).filter(i => i >= 0) : head.map((_, i) => i), rows = all.map(r => keep.map(i => r[i]))
    await log(db, c.var.u, `Exported the list for “${e.title}”`, 'event', e.id)
    c.header('Content-Type', 'text/csv; charset=utf-8'); c.header('Content-Disposition', `attachment; filename="${e.slug}.csv"`)
    return c.body('\ufeff' + rows.map(r => r.map(cell).join(',')).join('\r\n'))
  })
  api.get('/events/:id/door', async c => {
    const e = await door(c), q = (c.req.query('q') ?? '').trim().slice(0, 60), day = dayOf(e, c.req.query('day'))
    const r = (await db.one(`select (select count(*)::int from visits where event_id=$1 and day=$2) arrived,
      ${list('select a.name,n.team_name,v.at checked_in_at from visits v join attendees a on a.id=v.attendee_id join entries n on n.id=a.entry_id where v.event_id=$1 and v.day=$2 order by v.at desc limit 8')} recent,
      ${list('select d.*,coalesce(u.name,a.name) by_name,t.name taken_name from desk d left join users u on u.id=d.created_by left join attendees a on a.id=d.attendee_id left join users t on t.id=d.taken_by where d.event_id=$1 order by status desc,d.id desc limit 50')} desk`, [e.id, day]))!
    return c.json({ title: e.title, status: e.status, seats: e.seats, day, today: today(e), days: e.days, arrived: r.arrived, recent: dated(r.recent, 'checked_in_at'), desk: dated(r.desk, 'created_at', 'closed_at'),
      found: q.length < 2 ? [] : await db.all(`select a.code,a.name,n.team_name,n.status,(select at from visits v where v.attendee_id=a.id and v.day=$3) checked_in_at from attendees a join entries n on n.id=a.entry_id where a.event_id=$1 and a.active and (a.name ilike $2 or n.team_name ilike $2) order by a.name limit 20`, [e.id, '%' + q.replace(/[%_\\]/g, '\\$&') + '%', day]) })
  })
  api.post('/events/:id/checkin', async c => {
    const e = await door(c), b = await body(c, z.strictObject({ code: R(200), day: z.number().int().min(0).nullable().optional() })), k = b.code.split('/').pop()!.toUpperCase(), day = dayOf(e, b.day)
    if (!['open', 'live'].includes(e.status)) fail(409, 'Check-in works once the event is open or live.')
    // one visit per person per day is the primary key, so two scanners can't both let the same ticket in.
    // the ticket is held while it's read, so one being cancelled at this moment is either in or out, never both
    const hit = await db.one(`with a as (select a.id,a.name,n.team_name from attendees a join entries n on n.id=a.entry_id where n.status='confirmed' and a.code=$1 and a.event_id=$2 and a.active for update of a),
      v as (insert into visits(attendee_id,event_id,day,by) select id,$2,$4,$3 from a on conflict do nothing returning attendee_id)
      update attendees x set checked_in_at=coalesce(x.checked_in_at,now()),checked_in_by=coalesce(x.checked_in_by,$3) from v join a on a.id=v.attendee_id where x.id=v.attendee_id returning a.name,a.team_name,x.email`, [k, e.id, c.var.u.id, day])
    // nth: how many events they've been to, counting this one, so the desk can say hello properly
    if (hit) { const { email, ...h } = hit; return c.json({ ok: true, ...h, nth: (await db.one('select count(distinct event_id)::int n from attendees where lower(email)=lower($1) and active and checked_in_at is not null', [email]))!.n }) }
    const a = await db.one('select a.name,a.active,a.event_id,(select at from visits v where v.attendee_id=a.id and v.day=$2) checked_in_at,n.status,n.team_name from attendees a join entries n on n.id=a.entry_id where a.code=$1', [k, day])
    if (!a || a.event_id !== e.id) return c.json({ ok: false, why: a ? 'This ticket is for a different event.' : 'No ticket has this code.' })
    return c.json({ ok: false, name: a.name, team_name: a.team_name, at: a.checked_in_at, why: a.checked_in_at ? 'Already checked in' : !a.active ? 'This ticket was cancelled.' : 'Still on the waiting list.' })
  })
  api.post('/events/:id/checkin/undo', async c => {
    const e = await boss(c), b = await body(c, z.strictObject({ code: R(40), day: z.number().int().min(0).nullable().optional() })), day = dayOf(e, b.day)
    const a = need(await db.one('delete from visits v using attendees a where a.id=v.attendee_id and a.code=$1 and a.event_id=$2 and v.day=$3 returning a.id', [b.code, e.id, day]), 'That check-in')
    await db.all('update attendees set checked_in_at=(select min(at) from visits where attendee_id=$1),checked_in_by=(select by from visits where attendee_id=$1 order by at limit 1) where id=$1', [a.id])
    await log(db, c.var.u, `Undid a check-in at “${e.title}”`, 'attendee', a.id); return c.json({ ok: true })
  })
  api.post('/events/:id/desk', async c => { const e = await door(c), b = await body(c, z.strictObject({ kind: z.enum(['help', 'incident']), body: R(2000), place: S(100) })); return c.json(await insert(db, 'desk', { ...b, event_id: e.id, created_by: c.var.u.id })) })
  api.post('/events/:id/desk/:d/close', async c => { const e = await door(c); need(await db.one(`update desk set status='closed',closed_at=now() where id=$1 and event_id=$2 returning id`, [num(c, 'd'), e.id])); return c.json({ ok: true }) })
  api.delete('/events/:id/desk/:d', async c => { must(c.var.u, 'delete'); const e = await boss(c); need(await db.one('delete from desk where id=$1 and event_id=$2 returning id', [num(c, 'd'), e.id])); await log(db, c.var.u, `Deleted a desk note from “${e.title}”`, 'event', e.id); return c.json({ ok: true }) })
  api.delete('/events/:id/feedback/:a', async c => { must(c.var.u, 'delete'); const e = await boss(c); need(await db.one('delete from feedback where attendee_id=$1 and event_id=$2 returning rating', [num(c, 'a'), e.id])); await log(db, c.var.u, `Deleted a piece of feedback on “${e.title}”`, 'event', e.id); return c.json({ ok: true }) })
  api.get('/events/:id/report', async c => {
    const e = await boss(c), r = (await db.one(`select ${list(TOTALS)} items,${list('select day,count(*)::int n from visits where event_id=$1 group by day order by day')} by_day,
      (select count(*)::int from attendees a where a.event_id=$1 and a.active and (select count(*) from visits v where v.attendee_id=a.id)>=jsonb_array_length((select days from events where id=$1))) every,
      ${list(`select count(*)::int total,count(*) filter(where status='done')::int done from tasks where event_id=$1`)} tasks,${list(`select coalesce(sum(amount) filter(where kind='budget' and status in('approved','paid')),0)::bigint::text budget,coalesce(sum(amount) filter(where kind='expense' and status in('approved','paid')),0)::bigint::text spent from money where event_id=$1`)} money,
      ${list(`select count(*)::int total,count(*) filter(where kind='incident')::int incidents,count(*) filter(where status='open')::int open from desk where event_id=$1`)} desk,${list('select count(*)::int n,round(avg(rating),1)::float avg from feedback where event_id=$1')} rating,
      ${list('select attendee_id id,rating,good,better from feedback where event_id=$1 order by created_at desc limit 100')} said,${list(`select code,name,kind,note,email,issued_at,mailed_at,revoked from certificates where event_id=$1 order by kind<>'winner',kind,name`)} certificates`, [e.id]))!
    return c.json({ seats: e.seats, arrived: e.arrived, waiting: e.waiting, learned: e.learned, days: e.days, items: r.items, by_day: r.by_day, every: e.days.length > 1 ? r.every : null, tasks: r.tasks[0], money: r.money[0], desk: r.desk[0], rating: r.rating[0], said: r.said, certificates: dated(r.certificates, 'issued_at', 'mailed_at') })
  })
  api.post('/events/:id/certificates', async c => {
    must(c.var.u, 'certificates.issue'); const e = await event(db, num(c)); if (e.status != 'done') fail(409, 'Finish the event first. Certificates go to the people who checked in.')
    const every = (await c.req.json().catch(() => ({})) as Row)?.every === true ? Math.max(1, e.days.length) : 1
    const n = await db.tx(async q => { const who = await q.all(`select a.id,a.name,a.email from attendees a left join certificates x on x.attendee_id=a.id and x.kind='participant' where a.event_id=$1 and a.active and a.checked_in_at is not null and x.code is null and (select count(*) from visits v where v.attendee_id=a.id)>=$2`, [e.id, every]); for (const a of who) await q.all('insert into certificates(code,attendee_id,event_id,name,email,issued_by) values($1,$2,$3,$4,$5,$6)', [code(10), a.id, e.id, a.name, a.email, c.var.u.id]); if (who.length) await log(q, c.var.u, `Issued ${who.length} certificates for “${e.title}”`, 'event', e.id); return who.length })
    return c.json({ issued: n })
  })
  const certEvent = async (c: C) => { must(c.var.u, 'certificates.issue'); return event(db, num(c)) }
  // one certificate by hand: a winner, a guest, a speaker, or anyone the list missed
  api.post('/events/:id/certificates/one', async c => {
    const e = await certEvent(c); if (!['live', 'done'].includes(e.status)) fail(409, 'Certificates can go out once the event has started.')
    const b = await body(c, z.strictObject({ name: R(100), email: z.union([z.literal(''), Email]), kind: z.enum(KINDS), note: S(120), attendee_id: z.number().int().nullable() }).partial({ email: true, attendee_id: true }))
    if (b.attendee_id && !await db.one('select 1 from attendees where id=$1 and event_id=$2', [b.attendee_id, e.id])) fail(400, 'That person isn’t registered for this event.')
    if (b.attendee_id && await db.one('select 1 from certificates where attendee_id=$1 and kind=$2', [b.attendee_id, b.kind])) fail(409, `${b.name} already has a ${b.kind} certificate for this.`)
    const x = await insert(db, 'certificates', { code: code(10), event_id: e.id, name: b.name, email: b.email ?? '', kind: b.kind, note: b.note, attendee_id: b.attendee_id ?? null, issued_by: c.var.u.id })
    await log(db, c.var.u, `Issued a ${b.kind} certificate to ${b.name} for “${e.title}”`, 'event', e.id); return c.json(x)
  })
  // everyone who crewed the event, with their job as the note
  api.post('/events/:id/certificates/crew', async c => {
    const e = await certEvent(c); if (!['live', 'done'].includes(e.status)) fail(409, 'Certificates can go out once the event has started.')
    const n = await db.tx(async q => { const l = await q.all(`select u.id,u.name,u.email,k.job from event_crew k join users u on u.id=k.user_id where k.event_id=$1 and not exists(select 1 from certificates x where x.event_id=$1 and x.user_id=u.id and x.kind='crew')`, [e.id]); for (const p of l) await q.all(`insert into certificates(code,event_id,name,email,kind,note,user_id,issued_by) values($1,$2,$3,$4,'crew',$5,$6,$7)`, [code(10), e.id, p.name, p.email, p.job || 'crew', p.id, c.var.u.id]); if (l.length) await log(q, c.var.u, `Issued ${l.length} crew certificates for “${e.title}”`, 'event', e.id); return l.length })
    return c.json({ issued: n })
  })
  // a pasted list, for a whole results sheet at once. Pasting it again adds only what's new.
  api.post('/events/:id/certificates/many', async c => {
    const e = await certEvent(c); if (!['live', 'done'].includes(e.status)) fail(409, 'Certificates can go out once the event has started.')
    const b = await body(c, z.strictObject({ kind: z.enum(KINDS), people: z.array(z.strictObject({ name: R(100), note: S(120), email: z.union([z.literal(''), Email]) })).min(1).max(200) }))
    const n = await db.tx(async q => {
      await q.one('select 1 from events where id=$1 for update', [e.id]); let n = 0
      for (const p of b.people) {
        const a = p.email ? await q.one('select id from attendees where event_id=$1 and lower(email)=$2 and active', [e.id, p.email]) : undefined
        if (await q.one(`select 1 from certificates where event_id=$1 and kind=$2 and (attendee_id=$3::int or lower(name)=lower($4) and note=$5 and (email=$6 or email='' or $6=''))`, [e.id, b.kind, a?.id ?? null, p.name, p.note, p.email])) continue
        await insert(q, 'certificates', { code: code(10), event_id: e.id, ...p, kind: b.kind, attendee_id: a?.id ?? null, issued_by: c.var.u.id }); n++
      }
      if (n) await log(q, c.var.u, `Issued ${n} ${b.kind} certificates for “${e.title}”`, 'event', e.id); return n
    })
    return c.json({ issued: n, skipped: b.people.length - n })
  })
  // every certificate of the event with its design, to print them all at once
  api.get('/events/:id/certificates', async c => { const e = await certEvent(c); return c.json({ design: designFor(await setting('certificate'), e.cert), event: { title: e.title, starts_at: e.starts_at, ends_at: e.ends_at, days: e.days, place: e.place, site: o.site }, list: await db.all(`select code,name,kind,note,issued_at from certificates where event_id=$1 and not revoked order by kind<>'winner',kind,name`, [e.id]) }) })
  api.put('/events/:id/cert', async c => { const e = await certEvent(c), b = await body(c, z.strictObject({ design: CertDesign })); await db.all('update events set cert=$2 where id=$1', [e.id, JSON.stringify(b.design)]); await log(db, c.var.u, `Changed the certificate design for “${e.title}”`, 'event', e.id); return c.json({ ok: true }) })
  // email each certificate that has an address and hasn't been sent yet
  api.post('/events/:id/certificates/mail', async c => {
    const e = await certEvent(c)
    const n = await db.tx(async q => { const l = await q.all(`update certificates set mailed_at=now() where event_id=$1 and email<>'' and not revoked and mailed_at is null returning code,name,email`, [e.id]); for (const x of l) await mail(q, { name: x.name, email: x.email, kind: 'event', subject: `Your certificate for ${e.title}`, body: `Hi ${x.name},\n\nThank you for being part of ${e.title}. Here is your certificate:\n${o.site}/verify/${x.code}\n\nOpen it to print it or save it as a PDF. Anyone can check it is real with that link.` }); if (l.length) await log(q, c.var.u, `Emailed ${l.length} certificates for “${e.title}”`, 'event', e.id); return l.length })
    return c.json({ mailed: n })
  })
  // a picture for a certificate: PNG (keeps a signature's see-through background) or JPEG
  api.post('/images', async c => {
    must(c.var.u, 'certificates.issue')
    const b = await body(c, z.strictObject({ data: z.string().max(1_400_000, 'That picture is too big. Use one under 1 MB.').regex(/^(iVBORw0KGgo|\/9j\/)[A-Za-z0-9+/]+={0,2}$/, 'Use a PNG or JPEG picture.') }))
    const v = code(16); await db.all('insert into images(v,data,type,created_by) values($1,$2,$3,$4)', [v, b.data, b.data.startsWith('/9j/') ? 'image/jpeg' : 'image/png', c.var.u.id]); return c.json({ url: '/api/public/image/' + v })
  })
  api.get('/certificate-design', async c => { must(c.var.u, 'certificates.issue'); return c.json(await setting('certificate')) })
  api.get('/certificates', async c => { must(c.var.u, 'certificates.issue'); return c.json(await db.all('select x.*,e.title from certificates x join events e on e.id=x.event_id order by issued_at desc,x.name limit 1000')) })
  api.post('/certificates/:k/revoke', async c => { must(c.var.u, 'certificates.issue'); need(await db.one('update certificates set revoked=not revoked where code=$1 returning code', [c.req.param('k')])); await log(db, c.var.u, 'Changed whether a certificate is valid', 'certificate'); return c.json({ ok: true }) })

  api.patch('/certificates/:k', async c => { must(c.var.u, 'certificates.issue'); const b = await body(c, z.strictObject({ name: R(100), note: S(120), email: z.union([z.literal(''), Email]) }).partial()); need(await db.one(`update certificates set name=coalesce($2,name),note=coalesce($3,note),email=coalesce($4,email) where code=$1 returning code`, [c.req.param('k'), b.name ?? null, b.note ?? null, b.email ?? null])); await log(db, c.var.u, `Corrected the name on a certificate to ${b.name}`, 'certificate'); return c.json({ ok: true }) })
  api.delete('/certificates/:k', async c => { must(c.var.u, 'delete'); const x = need(await db.one('delete from certificates where code=$1 returning name', [c.req.param('k')])); await log(db, c.var.u, `Deleted ${x.name}’s certificate`, 'certificate'); return c.json({ ok: true }) })

  // ---------- recruiting
  const applicant = async (c: C) => need(await db.one(`select a.* from applicants a where ${APPL} and a.id=$5`, [...applArgs(c.var.u), num(c)]), 'That application')
  api.get('/applicants', async c => c.json(await db.all(`select a.id,a.name,a.year,a.course,a.first_team,a.second_team,a.stage,a.interview_at,a.interviewer,a.created_at,(select count(*)::int from reviews r where r.applicant_id=a.id) reviews from applicants a where ${APPL} order by a.id desc`, applArgs(c.var.u))))
  api.get('/applicants/:id', async c => {
    const u = c.var.u, a = await applicant(c), all = await db.all('select r.*,u.name from reviews r join users u on u.id=r.user_id where applicant_id=$1 order by r.updated_at', [a.id]), mine = all.find(r => r.user_id === u.id), see = !!mine || can(u, 'recruit.decide')
    // you see other people's scores after writing your own, so nobody copies the first opinion
    return c.json({ ...a, rubric: await setting('rubric'), mine: mine ?? null, reviews: see ? all : [], hidden: see ? 0 : all.length, any: can(u, 'override') ? Object.keys(STAGES).filter(s => s != a.stage) : [], moves: can(u, 'recruit.view') ? STAGES[a.stage].filter(s => s != 'selected' || can(u, 'recruit.decide')) : [] })
  })
  api.put('/applicants/:id/review', async c => {
    const a = await applicant(c), rubric: string[] = await setting('rubric'), b = await body(c, z.strictObject({ scores: z.record(z.string(), z.number().int().min(1).max(5)), note: S(5000) }))
    if (Object.keys(b.scores).some(k => !rubric.includes(k))) fail(400, 'The scoring list changed. Refresh and try again.')
    await db.all('insert into reviews(applicant_id,user_id,scores,note) values($1,$2,$3,$4) on conflict(applicant_id,user_id) do update set scores=$3,note=$4,updated_at=now()', [a.id, c.var.u.id, JSON.stringify(b.scores), b.note]); return c.json({ ok: true })
  })
  api.post('/applicants/:id/move', async c => {
    const u = c.var.u, first = await applicant(c); must(u, 'recruit.view')
    const b = await body(c, z.strictObject({ to: z.enum(Object.keys(STAGES) as [string, ...string[]]), interview_at: When.optional(), interview_place: S().optional(), interviewer: Id.optional(), offer_team: Team.optional(), offer_title: S(100).optional() }))
    const { to, ...x } = b
    await db.tx(async q => {
      const a = need(await q.one('select * from applicants where id=$1 for update', [first.id]))
      if (to !== a.stage && !STAGES[a.stage].includes(to) && !can(u, 'override') || to === a.stage && to != 'interview') fail(409, 'This application has already moved on. Refresh to see where it is.')
      if (to == 'selected') { must(u, 'recruit.decide'); if (!a.offer_team) fail(400, 'Offer them a place first, so we know which team they join.') }
      if (to == 'interview' && !(x.interview_at ?? a.interview_at)) fail(400, 'Pick a time for the interview.')
      if (to == 'proposed' && !(x.offer_team ?? a.offer_team)) fail(400, 'Pick the team they’d join.')
      if (to == 'proposed') mustTeam(u, x.offer_team ?? a.offer_team)
      const n = (await update(q, 'applicants', a.id, { ...x, stage: to, ...(to == 'proposed' ? { proposed_by: u.id } : {}) }))!
      const say = (subject: string, text: string) => mail(q, { name: a.name, email: a.email, kind: 'recruiting', subject, body: `Hi ${a.name},\n\n${text}` })
      if (to == 'interview') await say('Your HWI SIST interview', `We’d like to talk to you.\n\nWhen: ${new Date(n.interview_at).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', dateStyle: 'full', timeStyle: 'short' })}\nWhere: ${n.interview_place || 'We’ll tell you soon'}\n\nReply if that time doesn’t work.`)
      if (to == 'rejected') await say('About your HWI SIST application', 'Thank you for applying. We can’t offer you a place this time. Events are open to everyone, and you can apply again next time.')
      if (to == 'selected') {
        if (await q.one('select 1 from users where lower(email)=lower($1)', [a.email])) fail(409, 'Someone with this email is already in the crew.')
        const m = await insert(q, 'users', { name: a.name, email: a.email, role: 'member', team: n.offer_team, title: n.offer_title, term: await setting0(q, 'term') }), t = token()
        await q.all(`insert into invites values($1,$2,now()+interval '14 days')`, [sha(t), m.id])
        await say('Welcome to HWI SIST', `You’re in.\n\nSet your password and start here (the link works for 14 days):\n${o.site}/app/invite/${t}`)
      }
      await log(q, u, `Moved an application to ${to}`, 'applicant', a.id)
    })
    return c.json({ ok: true })
  })

  api.patch('/applicants/:id', async c => { const u = c.var.u, a = await applicant(c); must(u, 'recruit.decide'); const b = await body(c, z.strictObject({ name: R(100), email: Email, year: S(40), course: S(100), first_team: R(40), second_team: Team }).partial()); await update(db, 'applicants', a.id, b); await log(db, u, 'Corrected an application', 'applicant', a.id); return c.json({ ok: true }) })
  api.delete('/applicants/:id', async c => { const u = c.var.u, a = await applicant(c); must(u, 'delete'); await db.all('delete from applicants where id=$1', [a.id]); await log(db, u, 'Deleted an application', 'applicant'); return c.json({ ok: true }) })

  // ---------- money
  const seeMoney = `(m.created_by=$1 or $2 or ($3 and m.team=$4))`, moneyArgs = (u: User) => [u.id, can(u, 'money.approve'), can(u, 'tasks.manage'), u.team]
  api.get('/money', async c => c.json(await db.all(`select m.*,u.name by_name,d.name decided_name,e.title event from money m left join users u on u.id=m.created_by left join users d on d.id=m.decided_by left join events e on e.id=m.event_id where ${seeMoney} order by m.status='pending' desc,m.id desc`, moneyArgs(c.var.u))))
  api.post('/money', async c => {
    const u = c.var.u; must(u, 'money.request'); const b = await body(c, z.strictObject({ kind: z.enum(['budget', 'expense']), title: R(), amount: z.number().int().positive('Enter an amount.').max(1e9), note: S(2000), receipt: Link, team: Team, event_id: Id }))
    if (b.kind == 'expense' && !b.receipt) fail(400, 'receipt: Add a link to the bill or receipt.')
    if (b.team) mustTeam(u, b.team); const m = await insert(db, 'money', { ...b, team: b.team ?? u.team, created_by: u.id }); await log(db, u, `Asked for money: “${m.title}”`, 'money', m.id); return c.json(m)
  })
  api.post('/money/:id/decide', async c => {
    const u = c.var.u; must(u, 'money.approve'); const b = await body(c, z.strictObject({ to: z.enum(['approved', 'rejected', 'paid', 'pending']), decision: S(1000), amount: z.number().int().optional() })), m = need(await db.one('select * from money where id=$1', [num(c)]))
    const own = m.created_by === u.id, from = b.to == 'paid' ? 'approved' : 'pending'
    if (own && !top(u)) fail(403, 'Someone else has to decide on your own request.')
    if (m.status != from && !can(u, 'override')) fail(409, 'Someone already decided on this. Refresh to see it.')
    // yes is only yes to the amount they were looking at
    if (b.amount !== undefined && b.amount !== m.amount) fail(409, `The amount changed to ₹${m.amount} while you were looking. Check it again.`)
    if (b.to == 'rejected' && !b.decision) fail(400, 'Say why, so they know what to change.')
    if (!(await db.one(`update money set status=$2,decision=case when $3='' then decision else $3 end,decided_by=case when $2='pending' then null else $4::int end where id=$1 and status=$5 and amount=$6 returning id`, [m.id, b.to, b.decision, u.id, m.status, m.amount]))) fail(409, 'Someone already decided on this. Refresh to see it.')
    await log(db, u, `Marked ${own ? 'their own request ' : ''}“${m.title}” as ${b.to}`, 'money', m.id); return c.json({ ok: true })
  })
  const Money = z.strictObject({ kind: z.enum(['budget', 'expense']), title: R(), amount: z.number().int().positive('Enter an amount.').max(1e9), note: S(2000), receipt: Link, team: Team, event_id: Id }).partial()
  api.patch('/money/:id', async c => {
    const u = c.var.u, m = need(await db.one('select * from money where id=$1', [num(c)]), 'That request'), own = m.created_by === u.id, b = await body(c, Money)
    if (!(top(u) || own && m.status == 'pending' || !own && can(u, 'money.approve') && can(u, 'override'))) fail(403, own ? 'It’s already been decided. Ask the president to change it.' : 'That request isn’t yours.')
    if (b.team && b.team !== m.team) mustTeam(u, b.team)
    await db.tx(async q => { if ((await q.one('select status from money where id=$1 for update', [m.id]))?.status !== m.status) fail(409, 'Someone just decided on this. Refresh to see it.'); await update(q, 'money', m.id, b) })
    await log(db, u, `Changed “${m.title}”${b.amount && b.amount != m.amount ? ` from ₹${m.amount} to ₹${b.amount}` : ''}`, 'money', m.id); return c.json({ ok: true })
  })
  api.delete('/money/:id', async c => { const u = c.var.u, m = need(await db.one(`delete from money where id=$1 and (created_by=$2 and status='pending' or $3) returning title,amount,status`, [num(c), u.id, can(u, 'delete') && can(u, 'money.approve')]), 'A request you can take back'); await log(db, u, `Removed the ${m.status} request “${m.title}” for ₹${m.amount}`, 'money'); return c.json({ ok: true }) })

  // ---------- people
  const role = async (id: string) => need(await db.one('select * from roles where id=$1', [id]), 'That role')
  /** Is this role beyond you? Yes if it's senior, or if it holds a permission you don't: otherwise you could hand it to yourself. */
  const above = (u: User, r: Row) => !top(u) && (r.rank < u.rank || r.all_teams && !u.all_teams || r.caps.some((x: string) => !can(u, x)))
  /** Someone at your own level. You can work with them, but only the president or vice president can hand out their way in. */
  const peer = (u: User, r: Row) => !top(u) && r.rank <= u.rank
  const PEER = 'Only the president or vice president can do that for someone at your own level.'
  const invite = async (q: Q, id: number, by: number) => { const t = token(); await q.all('delete from invites where user_id=$1', [id]); await q.all(`insert into invites(token,user_id,expires_at,made_by) values($1,$2,now()+interval '7 days',$3)`, [sha(t), id, by]); return `${o.site}/app/invite/${t}` }
  api.get('/people', async c => { const u = club(c), boss = can(u, 'people.manage'); return c.json((await db.all(`select u.id,u.name,u.email,u.role,r.name role_name,r.rank,r.caps,r.all_teams,u.team,u.title,u.active,u.term,u.bio,u.late,u.ask,(select v from photos where user_id=u.id) photo,u.link,u.socials,u.publish,u.pass is null pending,(select count(*)::int from tasks t where t.assignee=u.id and status='done') finished,(select count(*)::int from event_crew c where c.user_id=u.id) events from users u join roles r on r.id=u.role where u.active or $1 order by u.active desc,r.rank,u.name`, [boss])).map(({ caps, all_teams, ...p }) => ({ ...p, email: boss || p.id === u.id ? p.email : undefined, manage: boss && !above(u, { rank: p.rank, caps, all_teams }) }))) })
  // The browser crops and shrinks the picture first, which also drops the hidden details phones add, like where it was taken.
  api.put('/profile/photo', async c => { const b = await body(c, z.strictObject({ data: z.string().max(190_000, 'That photo is too big.').regex(/^\/9j\/[A-Za-z0-9+/]+={0,2}$/, 'That isn’t a photo we can use.') })); await db.all('insert into photos(user_id,v,data) values($1,$2,$3) on conflict(user_id) do update set v=excluded.v,data=excluded.data', [c.var.u.id, code(20), b.data]); return c.json({ ok: true }) })
  api.get('/people/:id/photo', async c => { const id = num(c); if (id !== c.var.u.id) club(c); return jpeg(c, await db.one('select data from photos where user_id=$1', [id]), 'no-store') })
  api.delete('/people/:id/photo', async c => { const id = num(c); if (id !== c.var.u.id && !top(c.var.u)) fail(403, 'Only the president or vice president can take down someone else’s photo.'); await db.all('delete from photos where user_id=$1', [id]); return c.json({ ok: true }) })
  api.patch('/profile', async c => { const b = await body(c, z.strictObject({ name: R(100), bio: S(1000), late: S(120), ask: S(120), link: Link, socials: Socials, publish: z.boolean() }).partial({ socials: true })); await update(db, 'users', c.var.u.id, b); return c.json({ ok: true }) })
  api.post('/profile/password', async c => { const b = await body(c, z.strictObject({ old: Pass, password: Pass })), u = await db.one('select pass from users where id=$1', [c.var.u.id]); if (await limited(db, 'pw:' + c.var.u.id, 8)) fail(429, 'Too many tries. Wait a minute.'); if (!check(b.old, u!.pass)) fail(403, 'Your current password is wrong.'); await db.all('update users set pass=$2 where id=$1', [c.var.u.id, hash(b.password)]); await db.all('delete from invites where user_id=$1', [c.var.u.id]); await db.all('delete from sessions where user_id=$1 and token<>$2', [c.var.u.id, sha(getCookie(c, 'hwi')!)]); return c.json({ ok: true }) })
  api.post('/people', async c => {
    const u = c.var.u; must(u, 'people.manage'); const b = await body(c, z.strictObject({ name: R(100), email: Email, role: R(40), team: Team, title: S(100) })), as = await role(b.role); if (above(u, as)) fail(403, 'You can’t give someone a role above your own.'); if (peer(u, as)) fail(403, PEER)
    if (b.team) mustTeam(u, b.team)
    if (await db.one('select 1 from users where lower(email)=$1', [b.email])) fail(409, 'Someone with this email is already in the crew.')
    const link = await db.tx(async q => { const n = await insert(q, 'users', { ...b, term: await setting0(q, 'term') }); await log(q, u, `Invited ${b.name}`, 'person', n.id); return invite(q, n.id, u.id) }); return c.json({ link })
  })
  const target = async (c: C) => { must(c.var.u, 'people.manage'); const p = need(await db.one('select u.*,r.rank,r.caps,r.all_teams from users u join roles r on r.id=u.role where u.id=$1', [num(c)]), 'That person'); if (above(c.var.u, p)) fail(403, 'You can’t change someone above your own role.'); return p }
  api.patch('/people/:id', async c => {
    const u = c.var.u, p = await target(c), b = await body(c, z.strictObject({ name: R(100), email: Email, bio: S(1000), late: S(120), ask: S(120), link: Link, socials: Socials, publish: z.boolean(), role: R(40), team: Team, title: S(100), active: z.boolean(), term: S(20) }).partial())
    if (b.role && b.role !== p.role) { const as = await role(b.role); if (above(u, as)) fail(403, 'You can’t give someone a role above your own.'); if (peer(u, as)) fail(403, PEER) }
    if (b.team !== undefined && b.team !== p.team) { mustTeam(u, p.team); mustTeam(u, b.team) }
    if (['bio', 'late', 'ask', 'link', 'socials', 'publish'].some(k => k in b) && !top(u) && p.id !== u.id) fail(403, 'Only the president or vice president can change someone else’s public profile.')
    // the password is tied to the email, so a new email needs a new password
    const moved = !!b.email && b.email !== p.email; if (moved && p.id === u.id) fail(409, 'Change your own email from your profile, with your password.'); if (moved && peer(u, p)) fail(403, PEER)
    const link = await db.tx(async q => {
      await q.all('select pg_advisory_xact_lock(1)')
      if (moved && await q.one('select 1 from users where lower(email)=$1 and id<>$2', [b.email, p.id])) fail(409, 'Someone with this email is already in the crew.')
      await update(q, 'users', p.id, b); if (moved) { await q.all('update users set pass=null where id=$1', [p.id]); await q.all('delete from sessions where user_id=$1', [p.id]) }
      if (!(await q.one(TOP))) fail(409, 'The club always needs a president or vice president who can sign in. Give another person that role first.')
      if (b.active === false) await q.all('delete from sessions where user_id=$1', [p.id]); if (b.active === false || moved) await q.all('delete from invites where user_id=$1', [p.id])
      if (b.active === false || b.role && b.role !== p.role) await q.all('delete from invites where made_by=$1', [p.id])
      await log(q, u, b.active === false ? `Moved ${p.name} to past crew` : `Changed ${p.name}’s place in the crew`, 'person', p.id)
      return moved && p.active ? invite(q, p.id, u.id) : undefined
    }); return c.json({ ok: true, link })
  })
  // Work they did stays and shows no name; their comments and scores go. The log keeps the name.
  api.delete('/people/:id', async c => {
    const u = c.var.u, p = await target(c); must(u, 'delete'); if (p.id === u.id) fail(409, 'You can’t delete yourself. Someone else has to.')
    await db.tx(async q => {
      await q.all('select pg_advisory_xact_lock(1)')
      await q.all(`update history set action=action||' (by '||$2||')',user_id=null where user_id=$1`, [p.id, p.name])
      for (const [t, k] of [['events', 'lead_id'], ['events', 'created_by'], ['attendees', 'checked_in_by'], ['visits', 'by'], ['desk', 'created_by'], ['certificates', 'issued_by'], ['meetings', 'created_by'], ['tasks', 'assignee'], ['tasks', 'created_by'], ['posts', 'created_by'], ['applicants', 'interviewer'], ['applicants', 'proposed_by'], ['money', 'created_by'], ['money', 'decided_by'], ['sponsors', 'owner'], ['sponsors', 'created_by'], ['library', 'created_by'], ['handover', 'created_by']]) await q.all(`update ${t} set ${k}=null where ${k}=$1`, [p.id])
      for (const t of ['comments', 'reviews', 'users']) await q.all(`delete from ${t} where ${t == 'users' ? 'id' : 'user_id'}=$1`, [p.id])
      if (!(await q.one(TOP))) fail(409, 'The club always needs a president or vice president who can sign in.')
      await log(q, u, `Deleted ${p.name} from the crew`, 'person')
    }); return c.json({ ok: true })
  })
  api.post('/profile/email', async c => {
    const u = c.var.u, b = await body(c, z.strictObject({ email: Email, old: Pass, password: Pass })); if (await limited(db, 'pw:' + u.id, 8)) fail(429, 'Too many tries. Wait a minute.')
    if (!check(b.old, (await db.one('select pass from users where id=$1', [u.id]))!.pass)) fail(403, 'Your current password is wrong.')
    if (await db.one('select 1 from users where lower(email)=$1 and id<>$2', [b.email, u.id])) fail(409, 'Someone with this email is already in the crew.')
    await db.all('update users set email=$2,pass=$3 where id=$1', [u.id, b.email, hash(b.password)]); await db.all('delete from invites where user_id=$1', [u.id]); await db.all('delete from sessions where user_id=$1 and token<>$2', [u.id, sha(getCookie(c, 'hwi')!)]); await log(db, u, 'Changed their sign-in email', 'person', u.id); return c.json({ ok: true })
  })
  api.post('/people/:id/link', async c => { const p = await target(c); if (p.id !== c.var.u.id && peer(c.var.u, p)) fail(403, PEER); if (!p.active) fail(409, 'Bring them back into the crew first.'); await log(db, c.var.u, `Made a new sign-in link for ${p.name}`, 'person', p.id); return c.json({ link: await invite(db, p.id, c.var.u.id) }) })

  // ---------- club
  // The site's own emails hold tickets, private links and application results, from every team. Only people who can invite crew may open, change or send those.
  // Everyone else with the Outbox sees that they exist, and has full use of the messages people wrote here.
  const secret = (m: Row) => m.kind != 'message' || /\/(app\/invite|my|find)\//.test(m.body)
  const letters = async (c: C, ids: number[]) => { must(c.var.u, 'outbox.send'); const l = await db.all('select * from outbox where id=any($1::int[])', [ids]); if (!can(c.var.u, 'people.manage') && l.some(secret)) fail(403, 'This one has someone’s private details. Ask someone who can invite crew to open it.'); return l }
  api.get('/outbox', async c => { must(c.var.u, 'outbox.send'); const all = can(c.var.u, 'people.manage'); return c.json((await db.all(`select * from outbox order by status='waiting' desc,id desc limit 500`)).map(m => !all && secret(m) ? { ...m, name: '', email: '', body: '', locked: true } : m)) })
  // send_at: it waits until then. Empty means it goes with the next batch.
  const Letter = z.strictObject({ name: S(100), email: Email, subject: R(), body: R(10000), send_at: When.optional() })
  const Ids = z.strictObject({ ids: z.array(z.number().int()).min(1).max(500) })
  api.post('/outbox', async c => { must(c.var.u, 'outbox.send'); const m = await mail(db, { ...await body(c, Letter), kind: 'message' }); await log(db, c.var.u, `Wrote a message: “${m.subject}”`, 'outbox', m.id); return c.json({ id: m.id }) })
  /** One message to many people, each with their own name filled in where {name} is. */
  api.post('/outbox/many', async c => {
    must(c.var.u, 'outbox.send'); const b = await body(c, z.strictObject({ people: z.array(z.strictObject({ name: S(100), email: Email })).min(1, 'Add at least one person.').max(500, 'Keep it to 500 people at a time.'), subject: R(), body: R(10000), send_at: When.optional() }))
    const l = [...new Map(b.people.map(p => [p.email.toLowerCase(), p])).values()], fill = (t: string, n: string) => t.replace(/\{name\}/g, n || 'there')
    await db.tx(async q => { for (const p of l) await mail(q, { name: p.name, email: p.email, kind: 'message', subject: fill(b.subject, p.name), body: fill(b.body, p.name), send_at: b.send_at ?? null }); await log(q, c.var.u, `Wrote “${b.subject}” to ${l.length} people`, 'outbox') })
    return c.json({ added: l.length })
  })
  api.post('/outbox/delete', async c => { const b = await body(c, Ids); await letters(c, b.ids); const n = (await db.all('delete from outbox where id=any($1::int[]) returning id', [b.ids])).length; await log(db, c.var.u, `Deleted ${n} messages`, 'outbox'); return c.json({ deleted: n }) })
  /** Tries again after the email service gave up on it. */
  api.post('/outbox/retry', async c => { const b = await body(c, Ids); await letters(c, b.ids); await db.all(`update outbox set status='waiting',tries=0,claimed_at=null,sent_at=null where id=any($1::int[])`, [b.ids]); queue(); return c.json({ ok: true }) })
  /** A fresh copy of messages already sent, to send them again. */
  api.post('/outbox/copy', async c => { const b = await body(c, Ids), l = await letters(c, b.ids); for (const m of l) await mail(db, { name: m.name, email: m.email, kind: m.kind, subject: m.subject, body: m.body }); await log(db, c.var.u, `Sent ${l.length} messages again`, 'outbox'); return c.json({ added: l.length }) })
  /** Words the club writes often, kept to start new messages from. */
  const Template = z.strictObject({ name: R(80), subject: S(200), body: S(10000) })
  api.get('/outbox/templates', async c => { must(c.var.u, 'outbox.send'); return c.json((await setting('templates')) ?? []) })
  api.put('/outbox/templates', async c => { must(c.var.u, 'outbox.send'); const b = await body(c, z.array(Template).max(50)); await db.all(`insert into settings(key,value) values('templates',$1) on conflict(key) do update set value=$1`, [JSON.stringify(b)]); await log(db, c.var.u, 'Changed the Outbox templates', 'outbox'); return c.json({ ok: true }) })
  api.patch('/outbox/:id', async c => { await letters(c, [num(c)]); const b = await body(c, Letter.partial()); need(await update(db, 'outbox', num(c), b), 'That message'); await log(db, c.var.u, 'Changed a message', 'outbox', num(c)); return c.json({ ok: true }) })
  api.delete('/outbox/:id', async c => { await letters(c, [num(c)]); const m = need(await db.one('delete from outbox where id=$1 returning subject', [num(c)]), 'That message'); await log(db, c.var.u, `Deleted the message “${m.subject}”`, 'outbox'); return c.json({ ok: true }) })
  api.post('/outbox/sent', async c => { must(c.var.u, 'outbox.send'); const b = await body(c, z.strictObject({ ids: z.array(z.number().int()).min(1).max(500), sent: z.boolean() })); await letters(c, b.ids); await db.all(`update outbox set status=$2,sent_at=case when $2='sent' then now() end where id=any($1::int[])`, [b.ids, b.sent ? 'sent' : 'waiting']); return c.json({ ok: true }) })
  api.post('/outbox/send', async c => {
    must(c.var.u, 'outbox.send'); if (!o.send) fail(409, 'Email isn’t connected yet.')
    const b = await body(c, z.strictObject({ ids: z.array(z.number().int()).min(1).max(BATCH) })); await letters(c, b.ids)
    return c.json(await deliver(db, o.send!, b.ids).catch(() => fail(409, 'The email service didn’t answer. Try again in ten minutes.')))
  })
  api.get('/history', async c => { must(c.var.u, 'history.view'); const before = Number(c.req.query('before')) || 2 ** 31 - 1; return c.json(await db.all('select h.*,u.name from history h left join users u on u.id=h.user_id where h.id<$1 order by h.id desc limit 100', [before])) })
  api.get('/settings', async c => { if (!can(c.var.u, 'settings.manage')) must(c.var.u, 'recruit.decide'); return c.json({ ...Object.fromEntries((await db.all('select * from settings')).map(s => [s.key, s.value])), roles: await db.all('select * from roles order by rank,name') }) })
  api.patch('/settings', async c => {
    const u = c.var.u, b = await body(c, z.strictObject({ term: R(20), recruiting: z.boolean(), fast: z.boolean(), form: Questions, rubric: z.array(R(80)).min(1).max(12), checklist: z.array(z.strictObject({ title: R(200), team: Team, before: z.number().int().min(-90).max(365).nullable(), notes: S(2000), steps: z.array(R(200)).max(20), approval: z.boolean().optional() })).max(40), certificate: CertDesign }).partial())
    if (!Object.keys(b).length) fail(400, 'Nothing to change.')
    for (const [k, v] of Object.entries(b)) { must(u, ['term', 'checklist', 'fast'].includes(k) ? 'settings.manage' : k == 'certificate' ? 'certificates.issue' : 'recruit.decide'); await db.all('insert into settings(key,value) values($1,$2) on conflict(key) do update set value=$2', [k, JSON.stringify(v)]) }
    await log(db, u, b.fast !== undefined ? b.fast ? 'Turned on quick refreshing' : 'Turned off quick refreshing, to stay inside the free plan' : b.recruiting === undefined ? 'Changed the club settings' : b.recruiting ? 'Opened recruitment' : 'Closed recruitment', 'settings'); return c.json({ ok: true })
  })
  const Caps = z.array(z.enum(Object.keys(CAPS) as [string, ...string[]]))
  const ranks = z.number().int().min(2).max(5)
  /** President and vice president can shape every role except their own two, which are always complete. */
  const mayShape = (u: User, r: Row) => { must(u, 'settings.manage'); if (r.rank <= 1) fail(409, 'The president and vice president always have full control.'); if (!top(u) && (r.rank <= u.rank || above(u, r))) fail(403, 'You can only change roles below your own.') }
  const mayGrant = (u: User, b: { caps?: string[]; all_teams?: boolean }) => { if (!top(u) && (b.all_teams && !u.all_teams || b.caps?.some(x => !can(u, x)))) fail(403, 'You can’t give out something you don’t have yourself.') }
  api.post('/roles', async c => {
    const u = c.var.u, b = await body(c, z.strictObject({ name: R(60), rank: ranks })); mayShape(u, { rank: b.rank, caps: [] })
    const r = await insert(db, 'roles', { ...b, id: 'r' + code(8).toLowerCase(), all_teams: false, caps: ['club.view'] }); await log(db, u, `Added the ${b.name} role`, 'settings'); return c.json(r)
  })
  api.patch('/roles/:r', async c => {
    const u = c.var.u, r = await role(c.req.param('r')); mayShape(u, r); const b = await body(c, z.strictObject({ name: R(60), rank: ranks, caps: Caps, all_teams: z.boolean() }).partial()); mayGrant(u, b); if (b.rank && !top(u) && b.rank <= u.rank) fail(403, 'You can only change roles below your own.')
    for (const [k, v] of Object.entries(b)) await db.all(`update roles set ${k}=$2 where id=$1`, [r.id, pack(v)]); await log(db, u, `Changed what the ${b.name ?? r.name} role can do`, 'settings'); return c.json({ ok: true })
  })
  api.delete('/roles/:r', async c => {
    const u = c.var.u, r = await role(c.req.param('r')); mayShape(u, r); if (r.id == 'member') fail(409, 'New people start with this role, so it has to stay.')
    if (await db.one('select 1 from users where role=$1', [r.id])) fail(409, 'Someone still has this role. Give them another one first.')
    await db.all('delete from roles where id=$1', [r.id]); await log(db, u, `Deleted the ${r.name} role`, 'settings'); return c.json({ ok: true })
  })
  const TeamIn = z.strictObject({ name: R(80), color: z.string().regex(/^#[0-9a-f]{6}$/i), ink: z.enum(['#ffffff', '#09090b']), active: z.boolean() })
  api.post('/teams', async c => { must(c.var.u, 'settings.manage'); const b = await body(c, TeamIn); await insert(db, 'teams', { ...b, id: 't' + code(6).toLowerCase(), pos: 99 }); await log(db, c.var.u, `Added the ${b.name} team`, 'settings'); return c.json({ ok: true }) })
  api.patch('/teams/:t', async c => { must(c.var.u, 'settings.manage'); const b = await body(c, TeamIn); need(await db.one('update teams set name=$2,color=$3,ink=$4,active=$5 where id=$1 returning id', [c.req.param('t'), b.name, b.color, b.ink, b.active])); await log(db, c.var.u, `Changed the ${b.name} team`, 'settings'); return c.json({ ok: true }) })
  api.delete('/teams/:t', async c => {
    const u = c.var.u, id = c.req.param('t'); must(u, 'settings.manage'); must(u, 'delete'); const t = need(await db.one('select * from teams where id=$1', [id]), 'That team')
    await db.tx(async q => {
      if (await q.one('select 1 from applicants where first_team=$1', [id])) fail(409, 'Some applications ask for this team. Switch it off instead, or delete those first.')
      for (const [x, k] of [['users', 'team'], ['events', 'team'], ['meetings', 'team'], ['tasks', 'team'], ['posts', 'team'], ['money', 'team'], ['library', 'team'], ['handover', 'team'], ['applicants', 'second_team'], ['applicants', 'offer_team']]) await q.all(`update ${x} set ${k}=null where ${k}=$1`, [id])
      await q.all('delete from teams where id=$1', [id]); await log(q, u, `Deleted the ${t.name} team`, 'settings')
    }); return c.json({ ok: true })
  })
  contentRoutes(api, db, o.site)
  crewDay(api, db, o, door, boss)
  counterRoutes(api, db, door, boss)
  api.all('*', () => fail(404, 'Not found.'))
  app.route('/api', api)
  return app
}
