import { createContext, useContext, useEffect, useId, useRef, useState, useSyncExternalStore, type ComponentProps, type ReactNode } from 'react'
import { flushSync } from 'react-dom'
export type Row = Record<string, any>

// ---------- address bar
const subs = new Set<() => void>()
addEventListener('popstate', () => subs.forEach(f => f()))
/** Hold a page change until the new page has its content, for at most ms, so people never watch it assemble. */
const drawn = (ms: number) => new Promise<void>(ok => { const end = performance.now() + ms, look = () => { if (!document.querySelector('main .wait') || performance.now() > end) ok(); else setTimeout(look, 16) }; setTimeout(look) })
/** Pages flow into each other where the browser can do it (the title of an event travels from the list to its page), and simply change where it can't. */
export const go = (to: string, replace = false) => {
  const page = !replace && new URL(to, location.href).pathname != location.pathname, turn = () => { subs.forEach(f => f()); if (!replace && !to.includes('?')) scrollTo(0, 0) }
  history[replace ? 'replaceState' : 'pushState'](null, '', to)
  if (!page || !document.startViewTransition || document.hidden || matchMedia('(prefers-reduced-motion:reduce)').matches) return turn()
  const v = moving = document.startViewTransition(async () => { flushSync(turn); await drawn(300) }), end = () => { if (moving == v) moving = null }; v.ready.catch(() => {}); v.finished.then(end, end)
}
/** While one page slides into the next, the browser gives taps to the page as a whole. This finishes the slide and passes the tap to what's under the finger. */
let moving: ViewTransition | null = null, pressed: ViewTransition | null = null
// a finger can go down while the page is sliding and come up after it stopped
addEventListener('pointerdown', () => { pressed = moving }, true)
addEventListener('click', e => {
  const v = moving ?? pressed; pressed = null; if (!v || e.target != document.documentElement) return
  const on = () => { const x = document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>('a,button,summary,label,input,select,textarea'); x?.focus({ preventScroll: true }); x?.click() }
  v.finished.then(on, on); v.skipTransition()
}, true)
export const usePath = () => new URL(useSyncExternalStore(f => (subs.add(f), () => { subs.delete(f) }), () => location.href))
export const A = (p: ComponentProps<"a"> & { href: string }) => <a {...p} onClick={e => { if (e.metaKey || e.ctrlKey || e.shiftKey || e.button) return; e.preventDefault(); p.onClick?.(e); go(p.href) }} />
export const useOpen = (key: string): [number | null, (id: number | null) => void] => { const u = usePath(), v = Number(u.searchParams.get(key)); return [v || null, id => go(u.pathname + (id ? `?${key}=${id}` : ''), true)] }

// ---------- server
let version = 0; const vs = new Set<() => void>()
export const refresh = () => { version++; vs.forEach(f => f()) }
const loads = new Set<{ path: string; load: () => Promise<unknown> }>()
/** Asks again for one part of the screen instead of all of it. */
export const reload = (start: string) => Promise.all([...loads].filter(l => l.path.startsWith(start)).map(l => l.load()))
// Only changes carry x-hwi. A plain read matches what the page's <link rel=preload> already asked for, so it isn't asked twice.
export async function api<T = any>(path: string, method = 'GET', body?: unknown, extra: Record<string, string> = {}): Promise<T> {
  let r: Response
  try { r = await fetch('/api' + path, { method, headers: { ...(method == 'GET' ? {} : { 'x-hwi': '1' }), ...extra, ...(body === undefined ? {} : { 'content-type': 'application/json' }) }, body: body === undefined ? undefined : JSON.stringify(body) }) } catch { throw new Error('You’re offline, or the server isn’t running. Try again in a moment.') }
  const d = await r.json().catch(() => null)
  if (r.status == 401 && !path.startsWith('/public')) { dispatchEvent(new Event('signed-out')) }
  if (!r.ok) throw Object.assign(new Error(d?.error ?? 'Something broke. Try again.'), { status: r.status })
  return d
}
export function useApi<T = any>(path: string | null, every = 0) {
  const v = useSyncExternalStore(f => (vs.add(f), () => { vs.delete(f) }), () => version)
  const [s, set] = useState<{ path: string | null; data?: T; error?: string; at?: number }>({ path })
  useEffect(() => {
    if (!path) return; let on = true, at = 0, again: any = 0
    const load = () => { at = Date.now(); return api<T>(path).then(data => { if (on) set({ path, data, at: Date.now() }) }, e => {
      if (!on) return; set(o => o.path == path && o.data ? o : { path, error: e.status == 429 ? 'It’s busy right now. This page will open by itself in a moment.' : e.message })
      // everyone in the hall opened it at once: come back at a random moment, so they don't all return together
      if (e.status == 429) { clearTimeout(again); again = setTimeout(load, 5000 + Math.random() * 15000) }
    }) }
    const me = { path, load }; loads.add(me); load(); const t = every ? setInterval(() => document.hidden || load(), every) : 0
    // nothing is asked while the page is hidden, so catch up as soon as someone looks again
    const back = () => { if (every && !document.hidden && Date.now() - at >= Math.min(every, every > 3e4 ? 3e4 : 1e4)) load() }; document.addEventListener('visibilitychange', back)
    return () => { on = false; loads.delete(me); clearInterval(t); clearTimeout(again); document.removeEventListener('visibilitychange', back) }
  }, [path, v, every])
  return s.path == path ? s : { path } as typeof s
}
let say: (m: { text: string; bad?: boolean }) => void = () => {}
export const toast = (text: string, bad = false) => say({ text, bad })
export async function act(path: string, method: string, body?: unknown, done?: string) {
  try { const r = await api(path, method, body); refresh(); if (done) toast(done); return r ?? true } catch (e: any) { toast(e.message, true); return null }
}
export function Toasts() {
  const [m, set] = useState<{ text: string; bad?: boolean } | null>(null)
  useEffect(() => { say = set }, [])
  useEffect(() => { if (m) { const t = setTimeout(() => set(null), m.bad ? 7000 : 3000); return () => clearTimeout(t) } }, [m])
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => { const e = ref.current; if (!e) return; if (m) { try { e.hidePopover() } catch {} e.showPopover() } else try { e.hidePopover() } catch {} }, [m])
  return <div ref={ref} popover="manual" className={'toast' + (m?.bad ? ' bad' : '')} role={m?.bad ? 'alert' : 'status'}>{m?.text}</div>
}

// ---------- who's here
export type Club = { me: Row; demo: boolean; email: boolean; fast: boolean; term: string; caps: Record<string, string>; teams: Row[]; roles: Row[]; people: Row[]; events: Row[] }
export const ClubCtx = createContext<Club>(null as any)
export const useClub = () => { const c = useContext(ClubCtx); return { ...c, top: c.me.rank <= 1, can: (k: string) => c.me.caps.includes(k) as boolean, team: (id?: string | null) => c.teams.find(t => t.id == id), person: (id?: number | null) => c.people.find(p => p.id == id) } }

// ---------- small parts
/** Six bars. H is two, W is three, I is one: five teams, and you. */
export const Logo = () => <a href="/home" className="logo" aria-label="HWI SIST"><svg viewBox="0 0 96 72" aria-hidden="true"><path fill="currentColor" d="M0 0H10V31H16V0H26V72H16V41H10V72H0ZM35 0H45V62H51V24H61V62H67V0H77V72H35ZM86 0H96V72H86Z" /></svg><b>SIST</b></a>
export const Ring = ({ v, size = 26, label }: { v: number; size?: number; label?: string }) => <svg className="ring" width={size} height={size} viewBox="0 0 32 32" role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : true}><circle cx="16" cy="16" r="12.5" className="bg" /><circle cx="16" cy="16" r="12.5" pathLength="100" strokeDasharray={`${Math.min(1, v) * 100} 101`} className="fg" style={v <= 0 ? { opacity: 0 } : undefined} />{v >= 1 && <circle cx="16" cy="16" r="5" className="dot" />}</svg>
export const TeamTag = ({ id }: { id?: string | null }) => { const t = useClub().team(id); return t ? <span className="team"><i style={{ background: t.color }} />{t.name}</span> : <span className="team">Whole club</span> }
export const Load = ({ q, children }: { q: { data?: any; error?: string }; children: (d: any) => ReactNode }) => q.data !== undefined ? <>{children(q.data)}</> : q.error ? <p className="empty" role="alert">{q.error}</p> : <div className="wait" role="status" aria-busy="true"><span>Loading…</span><i /><i /><i /></div>
export const Empty = ({ children }: { children: ReactNode }) => <p className="empty">{children}</p>
export const Head = ({ title, children, name }: { title: string; children?: ReactNode; name?: string }) => { useEffect(() => { document.title = `${title} · HWI SIST` }, [title]); return <header className="head"><h1 style={name ? { viewTransitionName: name } : undefined}>{title}</h1>{children && <div className="acts">{children}</div>}</header> }
export function Busy({ run, children, className = 'btn', ...p }: { run: () => any; children: ReactNode; className?: string; disabled?: boolean; title?: string }) { const [b, set] = useState(false); return <button type="button" {...p} className={className} disabled={b || p.disabled} onClick={async () => { set(true); try { await run() } finally { set(false) } }}>{children}</button> }
/** How old the screen is, with a way to ask now. On the free plan screens refresh rarely by themselves. */
export const Updated = ({ at, part }: { at?: number; part: string }) => at ? <p className="sub updated noprint"><span>Updated {time(new Date(at).toISOString())}</span><Busy className="link" run={() => reload(part)}>Refresh</Busy></p> : null
/** Asks again in place, so nothing is removed with one tap and no browser pop-up is needed. */
export function Sure({ ask, children, run, className = 'btn line' }: { ask: string; children: ReactNode; run: () => any; className?: string }) {
  const [on, set] = useState(false)
  return on ? <span className="sure"><b>{ask}</b><Busy run={async () => { await run(); set(false) }} className="btn red">Yes</Busy><button type="button" className="btn line" autoFocus onClick={() => set(false)}>No</button></span> : <button type="button" className={className} onClick={() => set(true)}>{children}</button>
}
export function Panel({ title, close, children, wide }: { title: string; close: () => void; children: ReactNode; wide?: boolean }) {
  const r = useRef<HTMLDialogElement>(null), id = useId()
  useEffect(() => { const d = r.current!; if (!d.open) d.showModal(); return () => d.close() }, [])
  return <dialog ref={r} className={'panel' + (wide ? ' wide' : '')} aria-labelledby={id} onCancel={e => { e.preventDefault(); close() }} onMouseDown={e => { if (e.target == r.current) close() }}><div className="pin"><header><h2 id={id}>{title}</h2><button type="button" className="x" onClick={close} aria-label="Close">×</button></header>{children}</div></dialog>
}
/** The steps people need less often, behind one button. It closes on a tap outside, on Escape, and once something inside is done. */
export function More({ label = 'More', className = 'btn line', name, children }: { label?: ReactNode; className?: string; name?: string; children: ReactNode }) {
  const r = useRef<HTMLDetailsElement>(null)
  useEffect(() => { const shut = () => { if (r.current) r.current.open = false }, away = (e: Event) => { if (!r.current?.contains(e.target as Node)) shut() }, esc = (e: KeyboardEvent) => { if (e.key == 'Escape' && r.current?.open) { shut(); r.current.querySelector('summary')!.focus() } }
    addEventListener('pointerdown', away); addEventListener('keydown', esc); return () => { removeEventListener('pointerdown', away); removeEventListener('keydown', esc) } }, [])
  return <details ref={r} className="menu"><summary className={className} aria-label={name}>{label}</summary><div onClick={() => setTimeout(() => { if (r.current && !r.current.querySelector('.sure')) r.current.open = false })}>{children}</div></details>
}
/** One part of a long screen, folded to a line that says what's in it. Give it open and set to keep only one open at a time. */
export function Fold({ title, note, open, set, dim, children }: { title: string; note?: ReactNode; open?: boolean; set?: (open: boolean) => void; dim?: boolean; children: ReactNode }) {
  // a required answer left empty in a folded part has to open it, or the browser can't show what's missing
  const missing = (e: any) => { const d = e.currentTarget as HTMLDetailsElement; if (d.open || d.parentElement!.querySelector('.fold:has(:invalid)') != d) return; d.open = true; set?.(true) }
  return <details className={'fold' + (dim ? ' dim' : '')} open={open} onInvalidCapture={missing}><summary onClick={set && (e => { e.preventDefault(); set(!open) })}><b>{title}</b>{note && <span>{note}</span>}</summary><div className="in">{children}</div></details>
}
export const Copy = ({ text, children }: { text: string; children: ReactNode }) => <button type="button" className="btn line" onClick={() => navigator.clipboard.writeText(text).then(() => toast('Copied.'), () => toast('Couldn’t copy. Select the text instead.', true))}>{children}</button>

// ---------- forms
export type Field = { k: string; label: string; type?: 'text' | 'tel' | 'long' | 'email' | 'url' | 'password' | 'date' | 'datetime' | 'num' | 'select' | 'check' | 'color'; opts?: [any, string][]; hint?: string; req?: boolean; half?: boolean; auto?: string; min?: number | string; max?: number | string; attrs?: Record<string, any> }
export const local = (v?: string | null) => { if (!v) return ''; const d = new Date(v); return new Date(+d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 16) }
const show = (f: Field, v: any) => f.type == 'datetime' ? local(v) : f.type == 'check' ? !!v : v ?? ''
const read = (f: Field, v: any) => f.type == 'datetime' ? v ? new Date(v).toISOString() : null : f.type == 'date' ? v || null : f.type == 'num' ? v === '' ? null : Number(v) : f.type == 'select' ? v === '' ? null : typeof f.opts?.find(o => o[0] != null)?.[0] == 'number' ? Number(v) : v : v
export function Input({ f, v, set }: { f: Field; v: any; set: (v: any) => void }) {
  const id = useId(), p = { id, value: v, required: f.req, 'aria-describedby': f.hint ? id + 'h' : undefined, onChange: (e: any) => set(e.target.value), ...f.attrs }
  if (f.type == 'check') return <label className="check"><input type="checkbox" checked={!!v} onChange={e => set(e.target.checked)} /><span>{f.label}{f.hint && <small>{f.hint}</small>}</span></label>
  return <div className={'field' + (f.half ? ' half' : '')}><label htmlFor={id}>{f.label}{!f.req && f.type != 'select' && <small> optional</small>}</label>
    {f.type == 'long' ? <textarea {...p} rows={4} /> : f.type == 'select' ? <select {...p}>{!f.opts!.some(o => o[0] == null) && !v && <option value="" disabled>Choose…</option>}{f.opts!.map(o => <option key={String(o[0])} value={o[0] ?? ''}>{o[1]}</option>)}</select>
      : <input {...p} type={f.type == 'datetime' ? 'datetime-local' : f.type == 'num' ? 'number' : f.type ?? 'text'} min={f.min} max={f.max} autoComplete={f.auto ?? 'off'} minLength={f.type == 'password' && f.auto == 'new-password' ? 10 : undefined} {...f.attrs} />}
    {f.hint && <small id={id + 'h'} className="hint">{f.hint}</small>}</div>
}
export function Form({ fields, init = {}, save, go: label = 'Save', before, children }: { fields: Field[]; init?: Row; save: (v: any) => any; go?: string; before?: ReactNode; children?: ReactNode }) {
  const [v, set] = useState<Row>(() => Object.fromEntries(fields.map(f => [f.k, show(f, init[f.k])]))), [b, busy] = useState(false)
  return <form className="form" onSubmit={async e => { e.preventDefault(); if (b) return; busy(true); try { await save(Object.fromEntries(fields.map(f => [f.k, read(f, v[f.k])]))) } finally { busy(false) } }}>
    {fields.map(f => <Input key={f.k} f={f} v={v[f.k]} set={x => set(o => ({ ...o, [f.k]: x }))} />)}
    {before}<div className="acts"><button className="btn" disabled={b}>{b ? 'Saving…' : label}</button>{children}</div></form>
}
/** Tucked away on purpose: moving something out of order, or deleting it, should never compete with the normal next step. */
export function Control({ to, move, remove, ask, children }: { to?: [string, string][]; move?: (to: string) => any; remove?: () => any; ask?: string; children?: ReactNode }) {
  if (!to?.length && !remove && !children) return null
  return <details className="more"><summary>More controls</summary>{children}{!!to?.length && <Form go="Move it" fields={[{ k: 'to', label: 'Move straight to', type: 'select', req: true, opts: to, hint: 'Skips the usual steps.' }]} save={v => move!(v.to)} />}{remove && <div className="acts end"><Sure ask={ask ?? 'Delete it for good?'} run={remove}>Delete for good</Sure></div>}</details>
}
export const useOpts = () => { const c = useClub(); return { teams: [[null, 'Whole club'], ...c.teams.filter(t => t.active).map(t => [t.id, t.name])] as [any, string][], people: [[null, 'Nobody yet'], ...c.people.map(p => [p.id, p.name])] as [any, string][], events: [[null, 'No event'], ...c.events.map(e => [e.id, e.title])] as [any, string][] } }
/** Teams this person may file things under. */
export const useMyTeams = () => { const c = useClub(), o = useOpts(); return c.me.all_teams ? o.teams : o.teams.filter(t => t[0] && t[0] == c.me.team) }

// ---------- words
const F = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('en-IN', o)
const f1 = F({ weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }), f2 = F({ day: 'numeric', month: 'short', year: 'numeric' }), f3 = F({ hour: 'numeric', minute: '2-digit' })
export const when = (v?: string | null) => v ? f1.format(new Date(v)) : 'No date yet'
export const date = (v?: string | null) => v ? f2.format(new Date(v)) : ''
export const time = (v: string) => f3.format(new Date(v))
export const day0 = (d = new Date()) => d.toLocaleDateString('en-CA')
export const due = (v?: string | null) => { if (!v) return null; const n = Math.round((+new Date(v + 'T00:00') - +new Date(day0() + 'T00:00')) / 864e5); return { late: n < 0, text: n < -1 ? `${-n} days late` : n == -1 ? 'Due yesterday' : n == 0 ? 'Due today' : n == 1 ? 'Due tomorrow' : 'Due ' + F({ weekday: 'short', day: 'numeric', month: 'short' }).format(new Date(v + 'T00:00')) } }
export const rs = (n: number) => '₹' + n.toLocaleString('en-IN')
export const plural = (n: number, one: string, many = one + 's') => `${n} ${n == 1 ? one : many}`
export const clubChanged = () => dispatchEvent(new Event('club-changed'))
/** Slow on purpose: this is what makes stolen password hashes expensive to guess. The password itself never leaves the browser. */
export async function lock(email: string, password: string, isNew = false) {
  if (isNew && password.length < 10) throw new Error('Use at least 10 characters.') // the server never sees the length
  const t = new TextEncoder(), k = await crypto.subtle.importKey('raw', t.encode(password.normalize('NFKC')), 'PBKDF2', false, ['deriveBits'])
  const b = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: t.encode('hwi-sist:' + email.trim().toLowerCase()), iterations: 600_000 }, k, 256)
  return btoa(String.fromCharCode(...new Uint8Array(b))).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '')
}
