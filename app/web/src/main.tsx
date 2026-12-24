import { createRoot } from 'react-dom/client'
import { useEffect, useRef, useState } from 'react'
import './style.css'
import { A, act, api, ClubCtx, Form, Logo, More, Panel, Ring, Toasts, go, refresh, toast, useApi, useClub, usePath, lock, type Club, type Row } from './ui'
import { Today } from './today'
import { Work } from './work'
import { Events } from './events'
import { People } from './people'
import { Money } from './money'
import { ClubPages } from './club'
import { Public } from './public'
import { Fresh, HowTo, Install } from './install'
import { opened } from './open'
import { seenToday, sawToday, Welcome } from './welcome'

const NAV: [string, string, string][] = [['', 'Today', 'M4 11l8-7 8 7v9h-5v-6H9v6H4z'], ['work', 'Work', 'M4 7l2 2 3-4M4 17l2 2 3-4M13 7h7M13 17h7'], ['events', 'Events', 'M4 6h16v14H4zM4 11h16M8 3v5M16 3v5'], ['people', 'People', 'M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM2.5 20c0-4 3-6 6.500-6s6.500 2 6.500 6M16 4.500a3.500 3.500 0 0 1 0 6M18 14.500c2.300.8 3.500 2.700 3.500 5.500'], ['money', 'Money', 'M6 4h12M6 9h12M6 4h4a5 5 0 0 1 0 10H6l8 7'], ['club', 'Club', 'M5 21V4h14l-4 5 4 5H5']]

function Finder({ close }: { close: () => void }) {
  const [q, set] = useState(''), [at, move] = useState(0), [hits, got] = useState<Row[]>([]), c = useClub()
  const pages = NAV.filter(n => c.can('club.view') || !n[0]).map(n => ({ kind: 'Page', title: n[1], href: '/app' + (n[0] && '/' + n[0]) })).concat([['Calendar', 'work/calendar'], ['Meetings', 'work/meetings'], ['Content Desk', 'work/content'], ['Poster maker', 'work/poster'], ['Recruiting', 'people/recruiting'], ['Library', 'club/library'], ['My profile', 'people?person=' + c.me.id]].map(([title, h]) => ({ kind: 'Page', title, href: '/app/' + h })))
  useEffect(() => { move(0); if (q.trim().length < 2) return got([]); let on = true; const t = setTimeout(() => api('/search?q=' + encodeURIComponent(q.trim())).then(r => on && got(r), () => {}), 140); return () => { on = false; clearTimeout(t) } }, [q])
  const all = [...hits, ...pages.filter(p => p.title.toLowerCase().includes(q.toLowerCase()))], open = (h: Row) => { close(); go(h.href) }
  return <Panel title="Find anything" close={close}><input className="find" autoFocus value={q} aria-label="Search" placeholder="A task, a person, an event…" onChange={e => set(e.target.value)} onKeyDown={e => { if (e.key == 'ArrowDown') { e.preventDefault(); move(i => Math.min(all.length - 1, i + 1)) } if (e.key == 'ArrowUp') { e.preventDefault(); move(i => Math.max(0, i - 1)) } if (e.key == 'Enter' && all[at]) open(all[at]) }} />
    <ul className="hits">{all.map((h, i) => <li key={h.kind + h.href + h.title}><button className={i == at ? 'on' : ''} onMouseEnter={() => move(i)} onClick={() => open(h)}><b>{h.title}</b><span>{h.kind}</span></button></li>)}</ul>{!all.length && <p className="empty">Nothing by that name.</p>}</Panel>
}
function Shell({ path }: { path: string[] }) {
  const c = useClub(), [find, setFind] = useState(false), [how, setHow] = useState(false), main = useRef<HTMLElement>(null), sec = path[1] ?? ''
  useEffect(() => { const k = (e: KeyboardEvent) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() == 'k') { e.preventDefault(); setFind(true) } }; addEventListener('keydown', k); return () => removeEventListener('keydown', k) }, [])
  const nav = NAV.filter(n => c.can('club.view') || ['', 'events', 'people'].includes(n[0]))
  return <><a className="jump" href="#main">Skip to content</a>
    <header className="bar"><Logo /><nav aria-label="Main">{nav.map(([h, t, icon]) => <A key={h} href={'/app' + (h && '/' + h)} aria-current={sec == h ? 'page' : undefined}><svg viewBox="0 0 24 24" aria-hidden="true"><path d={icon} /></svg>{h == 'people' && !c.can('club.view') ? 'You' : t}</A>)}</nav>
      <div className="who">{c.can('club.view') && <button className="quiet" onClick={() => setFind(true)}>Find <kbd>Ctrl K</kbd></button>}<More className="quiet you" name={'You, ' + c.me.name} label={<i>{c.me.name.trim()[0]}</i>}><p><b>{c.me.name}</b><br /><small>{c.me.title || c.roles.find(r => r.id == c.me.role)?.name}</small></p><A href={'/app/people' + (c.can('club.view') ? '?person=' + c.me.id : '')}>My profile</A><Install how={() => setHow(true)} /><button onClick={async () => { await act('/logout', 'POST'); location.href = '/app' }}>Sign out</button></More></div></header>
    <Fresh />
    {c.demo && <p className="demo">Sample data. You’re looking as <b>{c.me.name}</b>.<span> Sign out to try another role.</span></p>}
    <main id="main" ref={main} tabIndex={-1}>{sec == '' ? <Today /> : sec == 'work' ? <Work sub={path[2]} /> : sec == 'events' ? <Events id={Number(path[2])} tab={path[3]} /> : sec == 'people' ? <People sub={path[2]} /> : sec == 'money' ? <Money sub={path[2]} /> : sec == 'club' ? <ClubPages sub={path[2]} /> : <p className="empty">There’s nothing at this address. <A href="/app">Go to Today</A></p>}</main>
    {find && <Finder close={() => setFind(false)} />}{how && <HowTo close={() => setHow(false)} />}</>
}
function Door({ invite }: { invite?: string }) {
  const s = useApi('/public/state'), inv = useApi(invite ? '/public/invite/' + invite : null)
  const enter = async (path: string, b: Row, email = b.email) => { try { await api('/public' + path, 'POST', b.password ? { ...b, password: await lock(email, b.password, path != '/login') } : b); if (invite) go('/app', true); dispatchEvent(new Event('signed-in')) } catch (e: any) { toast(e.message, true) } }
  const d = s.data
  return <div className="door"><div className="big"><Ring v={invite || d?.setup ? .3 : .84} size={220} /></div><main><Logo />
    {invite ? inv.error ? <><h1>This link doesn’t work any more.</h1><p>{inv.error}</p><A className="btn" href="/app">Go to sign in</A></> : inv.data && <><h1>{inv.data.known ? 'Set a new password' : `Welcome, ${inv.data.name}`}</h1><p>You’ll sign in with {inv.data.email}.</p><Form go="Save and enter" fields={[{ k: 'password', label: 'Choose a password', type: 'password', req: true, auto: 'new-password', hint: 'At least 10 characters.' }]} save={v => enter('/invite/' + invite, v, inv.data.email)} /></>
      : d?.setup ? <><h1>Start the club</h1><p>This makes the first account. You need the setup key. After this, you invite everyone else.</p><Form go="Start" fields={[{ k: 'key', label: 'Setup key', req: true }, { k: 'name', label: 'Your name', req: true, auto: 'name' }, { k: 'role', label: 'You are the', type: 'select', req: true, opts: [['president', 'President'], ['vice', 'Vice President']], hint: 'Both can control everything.' }, { k: 'email', label: 'Email', type: 'email', req: true, auto: 'email' }, { k: 'password', label: 'Password', type: 'password', req: true, auto: 'new-password', hint: 'At least 10 characters.' }]} init={{ role: 'president' }} save={v => enter('/setup', v)} /></>
        : d?.demo ? <><h1>Whose day do you want to see?</h1><p>Everyone here is made up. Each role sees different things.</p><ul className="pick">{d.people.map((p: Row) => <li key={p.id}><button onClick={() => enter('/demo', { id: p.id })}><b>{p.role}</b><span>{p.name}</span></button></li>)}</ul></>
          : d ? <><h1>Come in</h1><Form go="Sign in" fields={[{ k: 'email', label: 'Email', type: 'email', req: true, auto: 'username' }, { k: 'password', label: 'Password', type: 'password', req: true, auto: 'current-password' }]} save={v => enter('/login', v)} /><p className="hint">Forgot it? Ask the president for a new link.</p></> : <p>{s.error}</p>}</main></div>
}
function App() {
  const u = usePath(), path = u.pathname.split('/').filter(Boolean), [club, set] = useState<Club | null>(null), [ready, setReady] = useState(false), inApp = path[0] == 'app', [greeted, setGreeted] = useState(false)
  // The first-time welcome comes on whatever page someone lands, then leaves them there; only the check-in desk is never held up.
  // The daily hello is only at /app itself, so a link to a task or an event always opens straight away.
  const hello = !!club && !greeted && (!club.me.welcomed ? path[path.length - 1] != 'checkin' : path.length == 1 && !u.search && !seenToday(club.me.id))
  useEffect(() => { if (club?.me.welcomed && path.length > 1) sawToday(club.me.id) }, [club, path.length])
  const load = () => api('/me').then(set, () => set(null)).finally(() => setReady(true))
  // public pages sit on yellow and the crew app on white. Without this, a short crew page opened from a public one was half yellow.
  useEffect(() => { document.documentElement.style.background = inApp ? '' : '#fac800' }, [inApp])
  useEffect(() => { if (!inApp) return; load(); const out = () => set(null), inn = () => { setGreeted(false); refresh(); load() }; addEventListener('signed-out', out); addEventListener('signed-in', inn); addEventListener('club-changed', load); return () => { removeEventListener('signed-out', out); removeEventListener('signed-in', inn); removeEventListener('club-changed', load) } }, [inApp])
  useEffect(() => { if (!inApp || ready || path[1] == 'invite') opened() }, [inApp, ready])
  return <>{!inApp ? <Public path={path} /> : path[1] == 'invite' ? <Door invite={path[2]} /> : !ready ? null : club ? <ClubCtx.Provider value={club}>{hello ? <Welcome key={club.me.id} done={() => setGreeted(true)} /> : <Shell path={path} />}</ClubCtx.Provider> : <Door />}<Toasts /></>
}
createRoot(document.getElementById('root')!).render(<App />)
