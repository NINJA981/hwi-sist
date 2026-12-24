import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { act, api, clubChanged, day0, Form, go, TeamTag, useApi, useClub, type Row } from './ui'
import { ANSWERS, Photo, SOCIALS, flatSocials, packSocials } from './people'
import { todo } from './today'
import { first, greet, longest, news, quip } from './hello'

// ---------- once a day, on this device
const KEY = 'hwi-hello'
export const seenToday = (id: number) => { try { return localStorage.getItem(KEY) == id + ' ' + day0() } catch { return false } }
export const sawToday = (id: number) => { try { localStorage.setItem(KEY, id + ' ' + day0()) } catch {} }

type Mood = 'up' | 'lean' | 'hop'
/** The six bars go up one team at a time, and this person drops in as the I. It leans on the W when there's nothing to do, and hops when there is. */
function Bars({ name, mood, say }: { name: string; mood: Mood; say?: string }) {
  const t = useRef<SVGTextElement>(null)
  useLayoutEffect(() => {
    let on = true
    const fit = () => { const e = t.current; if (!on || !e) return; e.style.fontSize = ''; const n = e.getComputedTextLength(); if (n > 62) e.style.fontSize = 8 * 62 / n + 'px' }
    fit(); document.fonts?.ready.then(fit); return () => { on = false }
  }, [name])
  return <figure className={'bars ' + mood}><svg viewBox="0 -4 98 76" aria-hidden="true">{[[0, 0], [16, 0], [35, 0], [51, 24], [67, 0]].map(([x, y], i) => <rect key={x} className="up" style={{ animationDelay: i * 70 + 'ms' }} x={x} y={y} width="10" height={72 - y} />)}<path className="join" d="M9 31H17V41H9ZM44 62H68V72H44Z" /><g className="drop"><g className="you"><rect x="86" y="0" width="10" height="72" /><text ref={t} transform="translate(91 36) rotate(-90)">{name}</text></g></g></svg>{say && <figcaption>{say}</figcaption>}</figure>
}
function Screen({ title, name, mood = 'up', say, wide, children }: { title: string; name: string; mood?: Mood; say?: string; wide?: boolean; children: ReactNode }) {
  const h = useRef<HTMLHeadingElement>(null)
  useEffect(() => { document.title = 'Welcome · HWI SIST'; h.current?.focus({ preventScroll: true }); scrollTo(0, 0) }, [title])
  return <main id="main" className={'hello' + (wide ? ' ask' : '')}><Bars name={name} mood={mood} say={say} /><div className="hi"><h1 ref={h} tabIndex={-1} style={{ '--n': longest(title) } as any}>{title}</h1>{children}</div></main>
}
function Daily({ done }: { done: () => void }) {
  const c = useClub(), name = first(c.me.name), q = useApi('/today'), d = q.data, [hour] = useState(() => new Date().getHours())
  const all = d ? todo(d) : [], event = d && (d.event ?? d.shifts[0] ?? null), say = d && news({ things: all.length, late: all.filter((x: Row) => x.late).length, event })
  const leave = (to?: string) => { sawToday(c.me.id); if (to) go(to); done() }, out = useRef(leave); out.current = leave
  useEffect(() => { const k = (e: KeyboardEvent) => { if (e.key == 'Escape' || e.key == 'Enter' && !(e.target as Element).closest?.('a,button')) { e.preventDefault(); out.current() } }; addEventListener('keydown', k); return () => removeEventListener('keydown', k) }, [])
  const live = event?.status == 'live', mood = !d ? 'up' : live || all.some((x: Row) => x.late) ? 'hop' : !all.length || hour < 5 ? 'lean' : 'up'
  return <Screen title={greet(name, hour)} name={name} mood={mood} say={quip(c.me)}><div className="news" aria-live="polite">{say && <><p className="lead">{say.lead}</p>{say.more && <p>{say.more}</p>}</>}</div>
    <div className="acts">{live && <button className="btn" onClick={() => leave('/app/events/' + event.id + (c.can('club.view') ? '' : '/checkin'))}>Go to the event</button>}<button className={live ? 'btn line' : 'btn'} onClick={() => leave()}>{all.length ? 'Show me' : 'Go to Today'}</button></div></Screen>
}
function First({ done }: { done: () => void }) {
  const c = useClub(), me = c.me, name = first(me.name), crew = c.can('club.view'), [step, to] = useState(0), q = useApi(step == 2 ? '/today' : null), [busy, setBusy] = useState(false)
  // Even if saving this fails, nobody gets stuck here: it only means they see it again next time.
  const leave = async (path?: string) => { if (busy) return; setBusy(true); await api('/welcome', 'POST').catch(() => {}); sawToday(me.id); clubChanged(); if (path) go(path); done() }
  const role = me.title || c.roles.find(r => r.id == me.role)?.name
  if (step == 0) return <Screen title={`Welcome, ${name}.`} name={name} say={quip({ team: me.team })}><p className="lead">Five teams built the H and the W. You’re the I.</p><p className="role"><b>{role}</b><TeamTag id={me.team} /></p><div className="acts"><button className="btn" onClick={() => to(crew ? 1 : 2)}>Let’s go</button><button className="btn line" disabled={busy} onClick={() => leave()}>Skip</button></div></Screen>
  if (step == 1) return <Screen wide title="Put a face to it." name={name}><p className="lead">So the crew knows who’s who. All of it is optional, and you can change it later in your profile.</p><Photo p={me} />
    <Form go="Save and go on" init={flatSocials(me)} fields={[...ANSWERS.map(f => ({ ...f, half: true })), ...SOCIALS, { k: 'publish', label: 'Show my profile on the public team page', type: 'check', hint: 'Your photo, name, answers and links. Leave this off to keep it inside the crew.' }]} save={async v => { if (await act('/profile', 'PATCH', packSocials({ name: me.name, bio: me.bio, link: me.link, ...v }))) { clubChanged(); to(2) } }}><button type="button" className="btn line" onClick={() => to(2)}>Skip</button></Form></Screen>
  const d = q.data, one = d && todo(d)[0], shift = d?.shifts[0], next = one ? { title: one.title, sub: one.sub, href: one.href } : shift ? { title: shift.title, sub: 'Your shift: ' + (shift.job || 'Crew'), href: `/app/events/${shift.id}/checkin` } : d?.event ? { title: d.event.title, sub: 'The next event', href: '/app/events/' + d.event.id } : null
  return <Screen mood={d && !next ? 'lean' : 'up'} title={!d && !q.error ? 'One moment.' : next ? 'Here’s your first thing.' : 'You’re all set.'} name={name}><div className="news">{next ? <><p className="lead">{next.title}</p><p>{next.sub}</p></> : (d || q.error) && <p className="lead">Nothing’s waiting on you yet. Today is where it’ll show up.</p>}</div>
    <div className="acts">{next && <button className="btn" disabled={busy} onClick={() => leave(next.href)}>Open it</button>}<button className={next ? 'btn line' : 'btn'} disabled={busy} onClick={() => leave()}>Go to Today</button></div></Screen>
}
export function Welcome({ done }: { done: () => void }) {
  const c = useClub(), [isNew] = useState(!c.me.welcomed) // decided once: saving a photo reloads the club, and that mustn't change the screen
  return isNew ? <First done={done} /> : <Daily done={done} />
}
