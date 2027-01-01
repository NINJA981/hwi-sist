import { Fragment, useEffect, useState, type ReactNode } from 'react'
import { later, lib } from './parts'
import { useHuman } from './human'
import { first, inDays, longest } from './hello'
import { kindName } from './kinds'
import { After, Day, FindTeam, Judge, My, MyCard, Past, Projects, Screen } from './day'
import { pic } from './draw'
import { A, Copy, Form, Input, Load, Logo, Panel, Ring, Sure, act, api, date, go, plural, time, toast, useApi, when, type Field, type Row } from './ui'

// only someone checking a certificate needs the code that draws one
const cert = () => import('./cert'), CertView = later(() => cert().then(m => m.CertView)), PaperSize = later(() => cert().then(m => m.PaperSize))
const Frame = ({ children, tone = 'yel' }: { children: ReactNode; tone?: string }) => <div className={'pub ' + tone}><header className="bar"><Logo /><nav aria-label="Main"><a href="/home">Home</a><A href="/e">Events</A><a href="/team.html">Team</a><A href="/apply">Join</A></nav></header><main id="main">{children}</main><footer className="feet noprint"><div className="fend"><img src="/logo.svg" alt="HWI" width="96" height="72" /><p>Unfinished since 2026.</p></div><p className="fa">HackWithIndia SIST<br />Sathyabama Institute of Science and Technology<br />Jeppiaar Nagar, Rajiv Gandhi Salai, Chennai 600119</p><nav aria-label="More"><A href="/projects">What people built</A><A href="/my">Your HWI page</A><A href="/verify">Check a certificate</A><a href="/?story">Watch the story</a><a href="/privacy">Privacy</a><A href="/app">Crew sign in</A><a href="https://hackwithindia.in/">hackwithindia.in</a></nav></footer></div>
const T = ({ t }: { t: string }) => { useEffect(() => { document.title = t + ' · HWI SIST' }, [t]); return null }
export function Public({ path }: { path: string[] }) {
  const [a, b] = path
  if (a == 'live' && b) return <Screen slug={b} />
  return <Frame>{a == 'e' ? b ? <Event slug={b} /> : <Events /> : a == 't' && b ? <Ticket code={b} /> : a == 'projects' ? <Projects id={b} /> : a == 'judge' && b ? <Judge code={b} /> : a == 'find' && b ? <MyCard code={b} /> : a == 'my' ? <My token={b} /> : a == 'apply' ? <Apply /> : a == 'verify' ? b ? <Verify key={b} code={b} /> : <Check /> : <h1>There’s nothing at this address.</h1>}</Frame>
}
const KIND: Row = { long: 'long', choice: 'select', email: 'email', phone: 'tel', date: 'date', url: 'url', file: 'url', yes: 'check' }
const ask = (qs: Row[]): Field[] => qs.filter(q => q.type != 'note').map(q => ({ k: q.label, label: q.label, req: q.required && q.type != 'yes', hint: q.hint, type: KIND[q.type] ?? 'text', opts: q.type == 'choice' ? [...(q.required ? [] : [[null, 'Skip'] as [any, string]]), ...q.options.map((o: string) => [o, o])] : undefined }))
function Events() {
  const q = useApi<Row[]>('/public/events')
  return <><T t="Events" /><Load q={q}>{(l: Row[]) => l.length ? <><h1>What’s on</h1><ul className="soon">{l.map(e => <li key={e.id}><A href={'/e/' + e.slug}>{e.starts_at && <time dateTime={e.starts_at}><b>{new Date(e.starts_at).getDate()}</b>{new Date(e.starts_at).toLocaleDateString('en-IN', { month: 'short' })}</time>}<div><h2 style={{ viewTransitionName: 'ev-' + e.slug }}>{e.title}</h2>{e.summary && <p>{e.summary}</p>}<p><b>{e.starts_at ? when(e.starts_at) : 'Date to be announced'}</b>{e.place && <><br />{e.place}</>}</p></div></A></li>)}</ul></> : <><h1>Nothing’s open yet.</h1><p className="lead">The next event is still being made. Come back soon.</p></>}</Load><Past /></>
}
function Event({ slug }: { slug: string }) {
  const q = useApi('/public/events/' + slug), [got, setGot] = useState<Row | null>(null)
  return <Load q={q}>{e => { const o = e.opens_at && +new Date(e.now) < +new Date(e.opens_at), over = e.closes_at && +new Date(e.now) > +new Date(e.closes_at), can = e.status == 'open' && !o && !over
    const W: Row = e.reg?.words ?? {}, manual = e.reg?.waitlist == 'manual', shut = e.reg?.waitlist == 'off' && !e.seats_left && !manual
    const head = e.page?.hide?.includes('seats') || manual ? 'Register' : e.seats_left ? W.open_heading ? W.open_heading.replace('{seats}', String(e.seats_left)) : `${plural(e.seats_left, 'seat')} left` : W.full_heading || 'Full, but the waiting list is moving'
    return <><T t={e.title} /><EventView e={e} open={can && !got && !shut} card={got ? <Got g={got} note={e.page?.done} w={W} /> : e.status == 'cancelled' ? <h2>This one isn’t happening.</h2> : e.status == 'done' ? <h2>This one’s finished.</h2> : e.status == 'live' ? <h2>It’s happening right now.</h2> : shut ? <h2>{W.full_heading || 'It’s full. Registration has closed.'}</h2> : can ? <><h2>{head}</h2>{manual && <p>The crew looks at every registration and lets you know.</p>}<Register e={e} done={setGot} /></> : <><h2>{over ? W.closed || 'Registration has closed.' : o ? W.not_open || 'Registration isn’t open yet.' : W.closed || 'Registration is closed right now.'}</h2>{o && <p>It opens {when(e.opens_at)}.</p>}</>} />{e.status == 'done' && <After slug={slug} />}{e.status == 'open' && e.team_max > 1 && e.reg?.finder !== false && !got && <FindTeam slug={slug} />}{e.status == 'live' && <p className="acts more2"><a className="btn" href={'/live/' + slug}>Follow it live</a></p>}</> }}</Load>
}
const link = (s: string) => s.split(/(https?:\/\/[^\s)]+)/g).map((x, i) => i % 2 ? <a key={i} href={x} target="_blank" rel="noopener noreferrer">{x.replace(/^https?:\/\/(www\.)?/, '')}</a> : x)
/** Plain text with a little shape: a blank line starts a paragraph, lines starting with “- ” make a list, and links work. */
export const Rich = ({ text, className = '' }: { text?: string; className?: string }) => !text?.trim() ? null : <div className={'rich ' + className}>{text.trim().split(/\n\s*\n/).map((b, i) => { const ls = b.split('\n'); return ls.every(l => /^\s*[-•*]\s/.test(l)) ? <ul key={i}>{ls.map((l, j) => <li key={j}>{link(l.replace(/^\s*[-•*]\s/, ''))}</li>)}</ul> : <p key={i}>{ls.map((l, j) => <Fragment key={j}>{j > 0 && <br />}{link(l)}</Fragment>)}</p> })}</div>
const same = (a: string, b: string) => new Date(a).toDateString() == new Date(b).toDateString()
export const range = (a?: string | null, b?: string | null) => !a ? 'Date to be announced' : !b ? when(a) : same(a, b) ? `${when(a)} to ${time(b)}` : `${when(a)} to ${when(b)}`
const dayName = (e: Row, i: number) => e.days[i]?.label || `Day ${i + 1}`
/** The public page: what the crew wrote, in the order they chose. card is the registration box. */
const filled = (x: Row) => ['title', 'text', 'time', 'image', 'link'].some(k => x[k]?.trim())
/** draft: the editor's preview, which also shows sections nobody has filled in yet. */
export function EventView({ e, card, draft, open = !!draft }: { e: Row; card: ReactNode; draft?: boolean; open?: boolean }) {
  const p: Row = e.page ?? {}, hide = new Set<string>(p.hide ?? []), days: Row[] = e.days ?? [], blocks: Row[] = (p.blocks ?? []).filter((b: Row) => !b.hidden && (draft || b.body?.trim() || (b.items ?? []).some(filled)))
  const jump = <a className="btn" href="#register" onClick={x => { x.preventDefault(); x.currentTarget.closest('.evp')?.querySelector('#register')?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth' }) }}>{p.button || 'Register'}</a>
  return <div className={'evp tone-' + (p.tone || 'yellow')}>
    {p.cover && <img className="cover" src={pic(p.cover, 1600)} alt="" />}
    <h1 style={{ '--n': longest(e.title), viewTransitionName: draft ? undefined : 'ev-' + e.slug } as any}>{e.title}</h1>{e.summary && <p className="lead">{e.summary}</p>}
    {(!hide.has('when') || !hide.has('place') || !hide.has('teams')) && <dl className="when">
      {!hide.has('when') && <div><dt>When</dt><dd>{days.length > 1 ? <ul className="days">{days.map((d, i) => <li key={i}><b>{dayName(e, i)}</b> {range(d.starts_at, d.ends_at)}{d.place && d.place != e.place && <small>, {d.place}</small>}</li>)}</ul> : range(e.starts_at, e.ends_at)}</dd></div>}
      {!hide.has('place') && <div><dt>Where</dt><dd>{e.place || (days.find(d => d.place)?.place) || 'We’ll say soon'}</dd></div>}
      {!hide.has('teams') && <div><dt>Teams</dt><dd>{e.team_max == 1 ? 'Come on your own' : e.team_min == e.team_max ? `${e.team_min} people` : `${e.team_min} to ${e.team_max} people`}</dd></div>}
      {blocks.length > 0 && open && <div className="jump2">{jump}</div>}</dl>}
    {!hide.has('about') && <Rich text={e.about} className="about" />}
    {blocks.map((b, i) => <Block key={i} b={b} e={e} />)}
    {blocks.length > 0 && open && <div className="stick">{jump}</div>}
    <section className="card" id="register">{card}</section></div>
}
function Block({ b, e }: { b: Row; e: Row }) {
  // an entry with nothing typed in yet stays off the page
  const items: Row[] = (b.items ?? []).filter(filled), days: Row[] = e.days ?? []
  const body = b.type == 'schedule' ? (days.length > 1 ? days.map((_, i) => [i, items.filter(x => (x.day ?? 0) == i)] as [number, Row[]]).filter(x => x[1].length) : [[null, items] as [number | null, Row[]]]).map(([d, l]) => <Fragment key={String(d)}>{d != null && <h3>{dayName(e, d)}</h3>}<ol className="sched">{l.map((x, i) => <li key={i}><time>{x.time}</time><div><b>{x.title}</b><Rich text={x.text} /></div></li>)}</ol></Fragment>)
    : b.type == 'people' ? <ul className="folk">{items.map((x, i) => <li key={i}>{x.image ? <img src={pic(x.image, 500)} alt="" loading="lazy" /> : <i aria-hidden="true">{(x.title ?? '?').slice(0, 1)}</i>}<b>{x.link ? <a href={x.link} target="_blank" rel="noopener noreferrer">{x.title}</a> : x.title}</b><span>{x.text}</span></li>)}</ul>
    : b.type == 'faq' ? <div className="faq">{items.map((x, i) => <details key={i}><summary>{x.title}</summary><Rich text={x.text} /></details>)}</div>
    : b.type == 'prizes' ? <ol className="prizes">{items.map((x, i) => <li key={i}><b>{x.title}</b><Rich text={x.text} /></li>)}</ol>
    : b.type == 'sponsors' ? <ul className="logos">{items.map((x, i) => { const in_ = x.image ? <img src={pic(x.image, 500)} alt={x.title ?? ''} loading="lazy" /> : <b>{x.title}</b>; return <li key={i}>{x.link ? <a href={x.link} target="_blank" rel="noopener noreferrer">{in_}</a> : in_}</li> })}</ul>
    : b.type == 'gallery' ? <ul className="pics">{items.filter(x => x.image).map((x, i) => <li key={i}><img src={pic(x.image, 1000)} alt={x.title ?? ''} loading="lazy" /></li>)}</ul>
    : b.type == 'links' ? <div className="acts">{items.filter(x => x.link).map((x, i) => <a key={i} className="btn" href={x.link} target="_blank" rel="noopener noreferrer">{x.title || x.link}</a>)}</div>
    : b.type == 'contact' ? <ul className="plain">{items.map((x, i) => <li key={i}><b>{x.title}</b> {link(x.text ?? '')}</li>)}</ul> : null
  return <section className={'blk blk-' + b.type}>{b.title && <h2>{b.title}</h2>}<Rich text={b.body} />{body}</section>
}
/** One question on a registration form, of any kind the crew can ask. full: choices that have no places left. */
export function Answer({ q, v, set, full = [] }: { q: Row; v: string; set: (v: string) => void; full?: string[] }) {
  const gone = (o: string) => full.includes(o) && !v.split('\n').includes(o), name = (o: string) => gone(o) ? `${o} (full)` : o, opt = <small> optional</small>
  if (q.type == 'note') return <div className="note"><b>{q.label}</b>{q.hint && <Rich text={q.hint} />}</div>
  if (q.type == 'many') {
    const all = v.split('\n').filter(Boolean), pick = new Set(all.filter(x => q.options.includes(x))), other = all.find(x => !q.options.includes(x)) ?? '', most = q.max_picks && pick.size + (other ? 1 : 0) >= q.max_picks
    const put = (p: Set<string>, o: string) => set([...q.options.filter((x: string) => p.has(x)), ...(o.trim() ? [o] : [])].join('\n'))
    return <fieldset className="field many"><legend>{q.label}{!q.required && opt}</legend>{(q.hint || q.max_picks) && <small className="hint">{[q.hint, q.max_picks && `Pick up to ${q.max_picks}.`].filter(Boolean).join(' ')}</small>}{q.options.map((o: string) => <label key={o} className="check"><input type="checkbox" disabled={!pick.has(o) && (gone(o) || !!most)} checked={pick.has(o)} onChange={() => { const n = new Set(pick); if (n.has(o)) n.delete(o); else n.add(o); put(n, other) }} /><span>{name(o)}</span></label>)}
      {q.other && <input className="other" aria-label={`${q.label}: something else`} placeholder="Something else? Type it here" maxLength={200} disabled={!other && !!most} value={other} onChange={x => put(pick, x.target.value)} />}</fieldset>
  }
  if (q.type == 'yes') return <label className="check"><input type="checkbox" required={q.required} checked={v == 'Yes'} onChange={x => set(x.target.checked ? 'Yes' : '')} /><span>{q.label}{q.hint && <small>{q.hint}</small>}</span></label>
  if (q.type == 'choice' && (q.style == 'buttons' || q.other)) {
    const mine = q.options.includes(v) ? v : '', other = v && !mine ? v : '', typing = other !== ''
    return <fieldset className="field"><legend>{q.label}{!q.required && opt}</legend>{q.hint && <small className="hint">{q.hint}</small>}
      {q.style == 'buttons' ? <div className="chips pick">{q.options.map((o: string) => <button type="button" key={o} disabled={gone(o)} aria-pressed={mine == o} onClick={() => set(mine == o && !q.required ? '' : o)}>{name(o)}</button>)}{q.other && <button type="button" aria-pressed={typing} onClick={() => set(typing ? '' : '\u0000')}>Something else</button>}</div>
        : <select value={typing ? '\u0001' : mine} required={q.required && !typing} onChange={x => set(x.target.value == '\u0001' ? '\u0000' : x.target.value)}><option value="" disabled={q.required}>{q.required ? 'Choose…' : 'Skip'}</option>{q.options.map((o: string) => <option key={o} value={o} disabled={gone(o)}>{name(o)}</option>)}{q.other && <option value={'\u0001'}>Something else</option>}</select>}
      {q.style == 'buttons' && q.required && <input className="sr" tabIndex={-1} aria-hidden="true" required value={v.replace('\u0000', '')} onChange={() => {}} />}
      {typing && <input className="other" aria-label={`${q.label}: something else`} placeholder="Type it here" maxLength={200} required={q.required} autoFocus value={other.replace('\u0000', '')} onChange={x => set(x.target.value || '\u0000')} />}</fieldset>
  }
  // limits, a pattern and the words in the empty box go straight onto the box, so the browser checks them before anything is sent
  const text = !['number', 'date', 'choice'].includes(q.type), day = (n: number) => new Date(n * 864e5).toISOString().slice(0, 10)
  const attrs = { placeholder: q.placeholder || (q.type == 'file' ? 'https://drive.google.com/…' : undefined), ...(q.type == 'number' ? { min: q.min ?? undefined, max: q.max ?? undefined, step: 'any' } : q.type == 'date' ? { min: q.min != null ? day(q.min) : undefined, max: q.max != null ? day(q.max) : undefined } : text ? { minLength: q.min ?? undefined, maxLength: q.max ?? undefined } : {}), ...(q.pattern && text ? { pattern: q.pattern, title: q.pattern_msg || undefined } : {}) }
  return <Input f={{ k: q.label, label: q.label, req: q.required, hint: q.hint || (q.type == 'file' ? 'A link to the file, like Google Drive. Share it with “Anyone with the link”.' : undefined), type: q.type == 'number' ? 'num' : KIND[q.type] ?? 'text', attrs, opts: q.type == 'choice' ? [...(q.required ? [] : [[null, 'Skip'] as [any, string]]), ...q.options.map((o: string) => [o, name(o)] as [any, string])] : undefined }} v={v} set={x => set(x ?? '')} />
}
/** What's been answered so far, so a question can show or hide. A team question sees everyone's answers. */
const seenBy = (team: Row, people: Row[], me?: Row) => { const all: Row = { ...team }; for (const p of me ? [me] : people) for (const [k, x] of Object.entries(p.answers ?? {})) all[k] = all[k] ? all[k] + '\n' + x : x; return all }
const shows = (q: Row, seen: Row) => { if (!q.show_if) return true; const x = String(seen[q.show_if.q] ?? ''); return q.show_if.is ? x.split('\n').includes(q.show_if.is) : !!x.trim() }
/** Answers as the server wants them: nothing for questions that don't show, and no half-typed “Something else”. */
const tidy = (a: Row, qs: Row[], seen: Row) => Object.fromEntries(Object.entries(a).filter(([k]) => { const q = qs.find(x => x.label == k); return !q || shows(q, seen) }).map(([k, x]) => [k, String(x).replace(/\u0000/g, '')]))
export function Register({ e, done, preview }: { e: Row; done: (r: Row) => void; preview?: boolean }) {
  const [team, setTeam] = useState(''), [code, setCode] = useState(''), [p, setP] = useState<Row[]>(() => Array.from({ length: e.team_min }, () => ({ name: '', email: '', phone: '', answers: {} }))), [ans, setAns] = useState<Row>({}), [idem] = useState(() => crypto.randomUUID()), [busy, setBusy] = useState(false), hu = useHuman(), up = (i: number, b: Row) => setP(p.map((x, j) => j == i ? { ...x, ...b } : x))
  const r: Row = e.reg ?? {}, L: Row = r.labels ?? {}, W: Row = r.words ?? {}, phone = r.phone && r.phone != 'off', full: Row = e.full ?? {}
  const qs: Row[] = e.questions ?? [], mine = qs.filter(q => q.per == 'person'), ours = qs.filter(q => q.per != 'person'), solo = e.team_max == 1, everyone = seenBy(ans, p)
  const domain = r.domains?.length ? `Use your ${r.domains.map((d: string) => '@' + d).join(' or ')} email.` : undefined
  useEffect(() => { setP(l => l.length < e.team_min ? [...l, ...Array.from({ length: e.team_min - l.length }, () => ({ name: '', email: '', phone: '', answers: {} }))] : l) }, [e.team_min])
  const send = () => { const people = p.map(x => { const seen = { ...ans, ...x.answers }; return { name: x.name, email: x.email, ...(phone ? { phone: x.phone } : {}), answers: tidy(x.answers, qs, solo ? everyone : seen) } }); return { team_name: team, people, answers: tidy(ans, qs, everyone), ...(r.code ? { code } : {}), idem } }
  return <form className="form" onSubmit={async x => { x.preventDefault(); if (preview) return toast('This is a preview. Nothing was sent.'); if (busy) return; setBusy(true); try { done(await api(`/public/events/${e.slug}/register`, 'POST', send(), hu.head())) } catch (z: any) { toast(z.message, true); hu.again() } finally { setBusy(false) } }}>
    <Rich text={e.page?.intro} className="intro" />
    {r.code && <Input f={{ k: 'c', label: W.code_label || 'Invite code', req: true, hint: 'The crew gave this to the people who can register.' }} v={code} set={setCode} />}
    {!solo && <Input f={{ k: 't', label: L.team || 'Team name', req: r.team_name != 'optional' }} v={team} set={setTeam} />}{p.map((x, i) => <fieldset key={i}><legend>{solo || !i ? L.you || 'You' : `${L.person || 'Person'} ${i + 1}`}</legend><Input f={{ k: 'n', label: L.name || 'Name', req: true, half: true, auto: i ? 'off' : 'name' }} v={x.name} set={name => up(i, { name })} /><Input f={{ k: 'e', label: L.email || 'Email', type: 'email', req: true, half: true, auto: i ? 'off' : 'email', hint: domain }} v={x.email} set={email => up(i, { email })} />
      {phone && <Input f={{ k: 'p', label: L.phone || 'Phone number', type: 'tel', req: r.phone == 'required', half: true, auto: i ? 'off' : 'tel' }} v={x.phone} set={v => up(i, { phone: v })} />}
      {(solo ? [] : mine).filter(q => shows(q, { ...ans, ...x.answers })).map(q => <Answer key={q.label} q={q} full={full[q.label]} v={x.answers[q.label] ?? ''} set={v => up(i, { answers: { ...x.answers, [q.label]: v } })} />)}{i >= e.team_min && <button type="button" className="link" onClick={() => setP(p.filter((_, j) => j != i))}>Remove</button>}</fieldset>)}
    {p.length < e.team_max && <button type="button" className="btn line" onClick={() => setP([...p, { name: '', email: '', phone: '', answers: {} }])}>Add a person</button>}
    {/* someone coming alone answers every question once, so per-person questions just join the rest */}
    {(solo ? qs : ours).filter(q => shows(q, everyone)).map(q => <Answer key={q.label} q={q} full={full[q.label]} v={(solo && q.per == 'person' ? p[0].answers[q.label] : ans[q.label]) ?? ''} set={v => solo && q.per == 'person' ? up(0, { answers: { ...p[0].answers, [q.label]: v } }) : setAns({ ...ans, [q.label]: v })} />)}
    <p className="hint">{W.privacy || 'We use names and emails only to run this event. The crew running it can see them.'} <a href="/privacy">What we keep, and how to remove it</a>.</p>{!preview && hu.box}<div className="acts"><button className="btn" disabled={busy}>{busy ? 'Saving your seat…' : r.waitlist == 'manual' ? e.page?.button || 'Send it' : e.seats_left >= p.length ? e.page?.button || 'Get in' : W.full_button || 'Join the waiting list'}</button></div></form>
}
const Got = ({ g, note, w = {} }: { g: Row; note?: string; w?: Row }) => <><h2 tabIndex={-1} ref={r => r?.focus()}>{g.status == 'confirmed' ? w.in_title || 'You’re in.' : g.review ? w.review_title || 'Thanks. The crew will let you know.' : w.wait_title || 'You’re on the waiting list.'}</h2><Rich text={note} /><p><b>{w.save_note || `Save ${g.tickets.length > 1 ? 'these links' : 'this link'} now.`}</b> {g.tickets.length > 1 ? 'Each person needs their own ticket to get in.' : 'It’s your ticket.'}</p><ul className="plain">{g.tickets.map((t: Row) => <li key={t.code}><A href={'/t/' + t.code}><b>{t.name}</b></A> <Copy text={location.origin + '/t/' + t.code}>Copy link</Copy></li>)}</ul></>
const ok = (t: Row) => t.active && t.status == 'confirmed'
const hail = (t: Row) => !ok(t) || t.event_status == 'cancelled' ? t.name : t.event_status == 'done' ? t.checked_in_at ? `Thanks for coming, ${first(t.name)}.` : t.name : t.checked_in_at ? `Welcome, ${first(t.name)}.` : t.event_status == 'live' ? `It’s on, ${first(t.name)}.` : `You’re in, ${first(t.name)}.`
const soon = (t: Row) => ok(t) && ['approved', 'open'].includes(t.event_status) && t.starts_at && +new Date(t.starts_at) > Date.now() ? ` is ${inDays(t.starts_at)}.` : ''
/** Opens Google Calendar with the event filled in. It links the public page, not the ticket, which is private. */
const gcal = (t: Row) => { const f = (v: string | number) => new Date(v).toISOString().replace(/[-:]|\.\d+/g, ''); return 'https://calendar.google.com/calendar/render?' + new URLSearchParams({ action: 'TEMPLATE', text: t.title, dates: f(t.starts_at) + '/' + f(t.ends_at ?? +new Date(t.starts_at) + 72e5), location: t.place ?? '', details: location.origin + '/e/' + t.slug }) }
/** Where someone is between saving a seat and getting the certificate. */
function Way({ t }: { t: Row }) {
  const s: [string, boolean][] = [['Seat saved', true], [t.checked_in_at ? 'Checked in' : 'Check in', !!t.checked_in_at], ['Feedback', !!t.reviewed], ['Certificate', !!t.certificate]], at = s.findIndex(x => !x[1])
  return <ol className="way" aria-label="Your progress">{s.map(([n, did], i) => <li key={n} className={did ? 'did' : i == at ? 'at' : ''} aria-current={i == at ? 'step' : undefined}><Ring v={did ? 1 : i == at ? .3 : 0} size={30} />{n}</li>)}</ol>
}
/** The end of one page is the start of the next: no ticket, certificate or project is a dead end. */
export const Onward = ({ slug, done }: { slug?: string; done?: boolean }) => <nav className="onward noprint" aria-label="Where next">{slug && <A href={'/e/' + slug}><b>{done ? 'How it went' : 'The event page'}</b><span>{done ? 'Winners and what teams built' : 'The schedule, prizes and answers'}</span></A>}<A href="/my"><b>Your HWI page</b><span>Every ticket, stamp and certificate you have</span></A><A href="/e"><b>What’s on</b><span>The next thing to come to</span></A></nav>
function Ticket({ code }: { code: string }) {
  const q = useApi('/public/ticket/' + encodeURIComponent(code)), [img, setImg] = useState(''), [edit, setEdit] = useState(false)
  useEffect(() => { lib(() => import('qrcode')).then(m => m.default.toDataURL(location.origin + '/t/' + code, { margin: 1, width: 640, errorCorrectionLevel: 'M' })).then(setImg, () => {}) }, [code])
  return <Load q={q}>{t => <><T t="Your ticket" /><article className="ticket"><div><h1 style={{ '--n': longest(hail(t)) } as any}>{hail(t)}</h1><p className="lead">{t.title}{soon(t)}</p><p>{hail(t) != t.name && <><b>{t.name}</b><br /></>}{t.team_name && <>Team {t.team_name}<br /></>}{t.days?.length > 1 ? t.days.map((d: Row, i: number) => <Fragment key={i}>{d.label || `Day ${i + 1}`}: {range(d.starts_at, d.ends_at)}<br /></Fragment>) : when(t.starts_at)}<br />{t.place}</p></div>{!t.active || t.status == 'cancelled' ? <p className="stamp">Cancelled</p> : t.status == 'waitlisted' ? <p className="stamp">On the waiting list</p> : <figure><img src={img || undefined} alt={'Ticket code ' + t.code} width="320" height="320" /><figcaption>{t.code}</figcaption></figure>}{ok(t) && t.event_status != 'cancelled' && <Way t={t} />}</article>
    {ok(t) && ['approved', 'open', 'live'].includes(t.event_status) && <Day code={code} />}
    {t.checked_in_at && <section className="card"><h2>You’re checked in.</h2>{['live', 'done'].includes(t.event_status) && !t.reviewed && <Form go="Send" init={{ rating: '' }} fields={[{ k: 'rating', label: 'How was it?', type: 'select', req: true, opts: [[5, '5, loved it'], [4, '4, good'], [3, '3, fine'], [2, '2, not great'], [1, '1, bad']] }, { k: 'good', label: 'What worked', type: 'long' }, { k: 'better', label: 'What should change', type: 'long' }]} save={v => act(`/public/ticket/${code}/feedback`, 'POST', v, 'Thank you. The next one will be better for it.')} />}{t.reviewed && <p>Thanks for the feedback.</p>}{t.certificate && <A className="btn" href={'/verify/' + t.certificate}>Your certificate</A>}</section>}
    {ok(t) && !t.checked_in_at && ['approved', 'open'].includes(t.event_status) && t.starts_at && <div className="acts tcal"><a className="btn" href={`/api/public/ticket/${code}/calendar.ics`}>Add to calendar</a>{!(t.days?.length > 1) && <a className="btn line" href={gcal(t)} target="_blank" rel="noopener noreferrer">Google Calendar</a>}</div>}
    {t.can_edit && <p className="acts"><button className="btn line" onClick={() => setEdit(true)}>Change my answers</button></p>}{edit && <Panel title="Your answers" close={() => setEdit(false)}><Answers code={code} close={() => setEdit(false)} /></Panel>}
    {t.active && !t.checked_in_at && ['approved', 'open'].includes(t.event_status) && (t.can_cancel ? <p className="hint">Can’t make it? <Sure ask="Give up your seat?" className="link" run={() => act(`/public/ticket/${code}/cancel`, 'POST', undefined, 'Done. Someone on the waiting list may get it.')}>Give your seat to someone else</Sure>{t.cancel_by && <> You can do this until {when(t.cancel_by)}.</>}</p> : <p className="hint">It’s too close to the start to give your seat back here. If you can’t come, tell the crew.</p>)}<Onward slug={t.slug} done={t.event_status == 'done'} /></>}</Load>
}
/** Someone changing what they answered, from their ticket, while the crew allows it. */
function Answers({ code, close }: { code: string; close: () => void }) {
  const b = `/public/ticket/${encodeURIComponent(code)}/answers`, q = useApi(b)
  return <Load q={q}>{d => <ChangeAnswers d={d} save={async v => { if (await act(b, 'PUT', v, 'Saved.')) close() }} />}</Load>
}
function ChangeAnswers({ d, save }: { d: Row; save: (v: Row) => any }) {
  const [mine, setMine] = useState<Row>(d.mine ?? {}), [ours, setOurs] = useState<Row>(d.ours ?? {}), [ph, setPh] = useState<string>(d.my_phone ?? ''), qs: Row[] = d.questions ?? [], seen = { ...ours, ...mine }
  if (!d.can) return <p>Answers can’t be changed any more. Talk to the crew.</p>
  return <form className="form" onSubmit={async x => { x.preventDefault(); await save({ mine: tidy(mine, qs, seen), ours: tidy(ours, qs, seen), phone: ph }) }}>
    {d.phone != 'off' && <Input f={{ k: 'p', label: d.labels?.phone || 'Phone number', type: 'tel', req: d.phone == 'required' }} v={ph} set={setPh} />}
    {qs.filter(q => q.per == 'person' && shows(q, seen)).map(q => <Answer key={q.label} q={q} v={mine[q.label] ?? ''} set={v => setMine({ ...mine, [q.label]: v })} />)}
    {qs.filter(q => q.per != 'person' && shows(q, seen)).length > 0 && !d.solo && <h3>For the whole team</h3>}
    {qs.filter(q => q.per != 'person' && shows(q, seen)).map(q => <Answer key={q.label} q={q} v={ours[q.label] ?? ''} set={v => setOurs({ ...ours, [q.label]: v })} />)}
    <div className="acts"><button className="btn">Save</button></div></form>
}
// the giant from the film sleeps beside whatever the join page has to say, on top of whatever comes next
const Nap = later(() => import('./nap').then(m => m.Nap))
const Asleep = ({ children }: { children: ReactNode }) => <div className="asleep"><div>{children}</div><Nap /></div>
function Apply() {
  const q = useApi('/public/apply'), [ok, setOk] = useState(false), hu = useHuman()
  return <Load q={q}>{s => <><T t="Join" />{ok ? <Asleep><h1>Got it.</h1><p className="lead">Someone will read it properly. We’ll write to you either way.</p></Asleep> : !s.open ? <Asleep><h1>We’re not taking applications right now.</h1><p className="lead">You don’t need to be in the crew to come to our events.</p><A className="btn" href="/e">See events</A></Asleep> : <><Asleep><h1>Help build the thing.</h1><p className="lead">You don’t have to code. You do have to turn up.</p></Asleep><section className="card"><Form go="Send it" before={<><p className="hint">Only the crew reading applications sees this. <a href="/privacy">What we keep, and how to remove it</a>.</p>{hu.box}</>} fields={[{ k: 'name', label: 'Name', req: true, half: true, auto: 'name' }, { k: 'email', label: 'Email', type: 'email', req: true, half: true, auto: 'email' }, { k: 'year', label: 'Year', type: 'select', req: true, half: true, opts: ['1st year', '2nd year', '3rd year', '4th year', 'Other'].map(x => [x, x]) }, { k: 'course', label: 'Course', req: true, half: true }, { k: 'first_team', label: 'First choice', type: 'select', req: true, half: true, opts: s.teams.map((t: Row) => [t.id, t.name]) }, { k: 'second_team', label: 'Second choice', type: 'select', half: true, opts: [[null, 'None'], ...s.teams.map((t: Row) => [t.id, t.name] as [any, string])] }, ...ask(s.form).map(f => ({ ...f, k: 'q:' + f.k })), { k: 'consent', label: 'The crew choosing new members can read this and keep it for this recruitment.', type: 'check' }]}
    save={async v => { const answers: Row = {}, b: Row = {}; for (const [k, x] of Object.entries(v)) if (k.startsWith('q:')) answers[k.slice(2)] = x === true ? 'Yes' : x === false ? '' : x ?? ''; else b[k] = x; try { await api('/public/apply', 'POST', { ...b, answers }, hu.head()); setOk(true); scrollTo(0, 0) } catch (e: any) { toast(e.message, true); hu.again() } }} /></section></>}</>}</Load>
}
/** For someone holding a certificate whose QR code they can't scan. */
const TypeCode = () => <Form go="Check it" fields={[{ k: 'code', label: 'Code on the certificate', req: true, hint: 'The 10 letters and numbers at the end of the web address.' }]} save={v => { const k = v.code.trim().replace(/^.*\/verify\//i, '').replace(/[^a-z0-9]/gi, '').toUpperCase(); if (k) go('/verify/' + k) }} />
const Check = () => <><T t="Check a certificate" /><h1>Is it real?</h1><p className="lead">Scan the QR code on the certificate, or type its code here.</p><section className="card"><TypeCode /></section></>
/** For the person the certificate is about: LinkedIn's own form with everything filled in, and a link to send. */
function Mine({ x }: { x: Row }) {
  const url = x.site + '/verify/' + x.code, d = new Date(x.issued_at), t = x.design.texts?.[x.kind]?.heading || 'Certificate'
  const add = 'https://www.linkedin.com/profile/add?' + new URLSearchParams({ startTask: 'CERTIFICATION_NAME', name: `${t}, ${x.title}`, organizationName: x.design.org || 'HWI SIST', issueYear: String(d.getFullYear()), issueMonth: String(d.getMonth() + 1), certUrl: url, certId: x.code })
  return <div className="mine noprint"><b>Is it yours?</b><a className="btn" href={add} target="_blank" rel="noopener noreferrer">Add to LinkedIn profile</a>{'share' in navigator && <button type="button" className="btn line" onClick={() => navigator.share({ title: `${x.name}: ${x.title}`, url }).catch(() => {})}>Share</button>}<Copy text={url}>Copy link</Copy></div>
}
/** What a scanned QR code opens: first the answer, then the details to compare with the paper, then the certificate itself. */
function Verify({ code }: { code: string }) {
  const sample = code.toUpperCase() == 'SAMPLE', q = useApi(sample ? null : '/public/verify/' + encodeURIComponent(code))
  if (sample) return <><T t="Sample certificate" /><section className="proof meh"><h1>The QR code works.</h1><p>This one is from the certificate designer. Each issued certificate gets its own code.</p></section></>
  if (q.error && !q.data) return <><T t="Certificate not confirmed" /><section className="proof bad" role="alert"><h1>We can’t confirm this certificate.</h1><p>{q.error}</p><TypeCode /></section></>
  return <Load q={q}>{x => <><T t={x.revoked ? 'Withdrawn certificate' : 'Certificate'} />
    <section className={'proof noprint' + (x.revoked ? ' bad' : '')}><h1>{x.revoked ? 'This certificate was withdrawn.' : 'This certificate is real.'}</h1><p>{x.revoked ? 'HWI SIST issued it, then took it back. It’s no longer valid.' : 'HWI SIST issued it. Check that these details match the one you were given.'}</p>
      <dl className="facts"><dt>Name</dt><dd>{x.name}</dd><dt>For</dt><dd>{x.title}</dd><dt>As</dt><dd>{kindName(x.kind)}{x.note && x.kind != 'participant' ? ', ' + x.note : ''}</dd><dt>Issued</dt><dd>{date(x.issued_at)}</dd><dt>Code</dt><dd>{x.code}</dd></dl></section>
    {!x.revoked && <Mine x={x} />}
    {!x.revoked && <><PaperSize d={x.design} /><CertView d={x.design} x={x} /></>}{!x.revoked && <div className="acts noprint"><button className="btn" onClick={() => print()}>Print or save as PDF</button></div>}<Onward /></>}</Load>
}
