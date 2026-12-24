import { useEffect, useState } from 'react'
import { time, type Row } from './ui'
/** The time by the server's clock, ticking every second, so a phone with the wrong time still counts down right. */
export function useNow(server?: string) {
  const [off, setOff] = useState(0), [t, tick] = useState(() => Date.now())
  useEffect(() => { if (server) setOff(+new Date(server) - Date.now()) }, [server]); useEffect(() => { const i = setInterval(() => tick(Date.now()), 1000); return () => clearInterval(i) }, [])
  return t + off
}
export const left = (ms: number) => { const s = Math.max(0, Math.ceil(ms / 1000)), h = Math.floor(s / 3600), p = (n: number) => String(n).padStart(2, '0'); return h >= 48 ? `${Math.floor(h / 24)} days` : h ? `${h}:${p(Math.floor(s / 60) % 60)}:${p(s % 60)}` : `${p(Math.floor(s / 60))}:${p(s % 60)}` }
const at = (v: any) => +new Date(v)
/** What's on now and what comes after. A part with no end lasts until the next one starts, or two hours. */
export function where(agenda: Row[], now: number) {
  const end = (s: Row, i: number) => s.ends_at ? at(s.ends_at) : Math.min(agenda[i + 1] ? at(agenda[i + 1].starts_at) : Infinity, at(s.starts_at) + 72e5)
  const on = agenda.filter((s, i) => at(s.starts_at) <= now && end(s, i) > now).at(-1), next = agenda.find(s => at(s.starts_at) > now)
  return { on, next, until: on ? end(on, agenda.indexOf(on)) : null }
}
/** The one countdown that matters most right now: the crew's own timer, then what's next, then the end of what's on. */
export function count(d: Row, now: number): { label: string; to: number; place?: string } | null {
  if (d.timer && at(d.timer.until) > now) return { label: d.timer.label, to: at(d.timer.until) }
  const w = where(d.agenda, now)
  if (w.next) return { label: `${w.next.title} starts in`, to: at(w.next.starts_at), place: w.next.place }
  if (w.on && w.until) return { label: `${w.on.title} ends in`, to: w.until, place: w.on.place }
  if (d.starts_at && at(d.starts_at) > now) return { label: 'Starts in', to: at(d.starts_at), place: d.place }
  return null
}
export const Agenda = ({ list, now }: { list: Row[]; now: number }) => { const w = where(list, now), many = new Set(list.map(s => new Date(s.starts_at).toDateString())).size > 1
  return <ol className="agenda">{list.map((s, i) => { const past = s != w.on && at(s.starts_at) <= now, day = new Date(s.starts_at).toDateString(), head = many && (!i || day != new Date(list[i - 1].starts_at).toDateString()); return <li key={i} className={s == w.on ? 'on' : past ? 'past' : ''} aria-current={s == w.on ? 'step' : undefined}>{head && <h3>{new Date(s.starts_at).toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long' })}</h3>}<time>{time(s.starts_at)}</time><b>{s.title}</b><span>{[s == w.on && 'On now', s.place].filter(Boolean).join(', ')}</span></li> })}</ol> }
