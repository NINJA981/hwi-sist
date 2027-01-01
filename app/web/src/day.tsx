import { useEffect, useRef, useState } from 'react'
import { lib } from './parts'
import { useHuman } from './human'
import { first } from './hello'
import { A, Busy, Copy, Empty, Form, Load, Panel, Ring, Sure, Updated, act, api, date, go, plural, time, toast, useApi, when, type Field, type Row } from './ui'
import { Agenda, count, left, useNow, where } from './clock'
import { paint, pic, save, TONES } from './draw'
import { Built } from './live'

const T = ({ t }: { t: string }) => { useEffect(() => { document.title = t + ' · HWI SIST' }, [t]); return null }
/** What a team can be asked about their project. The crew chooses on the Live tab which of these are asked, and which have to be filled in. */
const ASK: Field[] = [{ k: 'about', label: 'How it works and what you’re proud of', type: 'long' }, { k: 'demo', label: 'Link to try it', type: 'url' }, { k: 'repo', label: 'Link to the code', type: 'url' }, { k: 'video', label: 'Link to a video', type: 'url' }, { k: 'drive', label: 'Google Drive link to a picture', type: 'url', hint: 'Share it with “Anyone with the link”.' }, { k: 'tags', label: 'Made with', hint: 'Like React, Arduino, Figma. Put commas between them.' }, { k: 'looking', label: 'Want to keep building? Who are you looking for?' }, { k: 'contact', label: 'How people can reach you', hint: 'Shown to everyone if you tick the box below.' }]
const SKILLS = ['Frontend', 'Backend', 'Mobile', 'Design', 'AI and data', 'Hardware', 'Pitching', 'First timer']

// ---------- the big screen, for a projector
export function Screen({ slug }: { slug: string }) {
  const [pace, setPace] = useState(15e3), q = useApi('/public/live/' + encodeURIComponent(slug), pace), now = useNow(q.data?.now), [full, setFull] = useState(false), [qr, setQr] = useState(''), box = useRef<HTMLDivElement>(null)
  const link = q.data?.look.qr_link || location.origin + '/e/' + slug
  useEffect(() => { lib(() => import('qrcode')).then(m => m.default.toDataURL(link, { margin: 2, width: 900 })).then(setQr, () => {}) }, [link])
  useEffect(() => { const f = () => setFull(!!document.fullscreenElement); document.addEventListener('fullscreenchange', f)
    // keeps the laptop from going to sleep in the middle of the event
    let lock: any; const hold = () => { if (!document.hidden) (navigator as any).wakeLock?.request('screen').then((l: any) => { lock = l }, () => {}) }; hold(); document.addEventListener('visibilitychange', hold)
    return () => { document.removeEventListener('fullscreenchange', f); document.removeEventListener('visibilitychange', hold); lock?.release() } }, [])
  useEffect(() => setPace(q.data?.fast ? 5e3 : 15e3), [q.data?.fast])
  if (!q.data) return <div className="screen"><T t="Live" /><div className="stage"><p className="huge">{q.error ?? ''}</p></div></div>
  const d = q.data, L = d.look, R = d.rotate, c = count(d, now), w = where(d.agenda, now), board = d.notices.filter((n: Row) => n.screen !== false)
  // a new announcement takes the screen for a while; after that, a pinned one is what stays up
  const fresh = board.find((n: Row) => now - +new Date(n.at) < d.notice.takeover * 1e3), main = fresh ?? board.find((n: Row) => n.pin) ?? board[0], big = d.timer?.big !== false && d.timer && +new Date(d.timer.until) > now
  const has: Row = { clock: c, schedule: d.agenda.length, notices: board.length, demos: d.demo, projects: true, winners: d.winners.length, join: qr, sponsors: d.sponsors.length, slides: d.slides.length }
  const pool = (R.scenes as string[]).filter(s => has[s]).flatMap(s => s == 'slides' ? d.slides.map((_: Row, i: number) => 'slide' + i) : [s])
  const turn = R.clock ? ['clock', ...pool.flatMap(s => s == 'clock' ? [] : [s, 'clock'])] : pool.length ? pool : ['clock'], beat = Math.floor(now / (R.secs * 1e3))
  const chosen = d.scene == 'auto' ? turn[beat % turn.length] : d.scene == 'slides' ? d.slides.length ? 'slide' + beat % d.slides.length : 'clock' : d.scene
  const scene = fresh && !['demos', 'winners'].includes(d.scene) ? 'notices' : big && !['demos', 'winners'].includes(d.scene) ? 'clock' : chosen, slide = scene.startsWith('slide') ? d.slides[+scene.slice(5)] : null
  // the schedule only has room for a few parts, so it starts from what's on now
  const rows = L.rows, at = Math.max(0, d.agenda.indexOf(w.on ?? w.next) - (w.on ? 0 : 1)), some = d.agenda.slice(Math.min(at, Math.max(0, d.agenda.length - rows))).slice(0, rows)
  const demoLeft = d.demo ? d.demo.paused ?? +new Date(d.demo.until) - now : 0, wifi = d.shown_wifi
  const style = { zoom: L.size / 100 }
  return <div className={'screen' + (full ? ' full' : '') + (L.theme == 'light' ? ' light' : '')} style={L.accent ? { '--y': L.accent } as any : undefined} ref={box}><T t={d.title} /><header style={{ zoom: L.size / 100 }}><b>{d.title}</b><span>{L.now && w.on ? `Now: ${w.on.title}` : ''}</span>{L.clock && <time>{time(new Date(now).toISOString())}</time>}</header>
    <div className="stage" key={scene} style={style}>{scene == 'schedule' && d.agenda.length ? <Agenda list={some} now={now} />
      : scene == 'notices' && main ? <><p className="kick">{time(main.at)}</p><p className="huge say">{main.text}</p></>
      : slide ? <>{slide.title && <p className="huge">{slide.title}</p>}{slide.body && <p className={slide.title ? 'under pre' : 'huge say pre'}>{slide.body}</p>}</>
      : scene == 'demos' && d.demo ? <><p className="kick">On stage{d.demo.of > 1 && `, ${d.demo.at} of ${d.demo.of}`}</p><p className="huge">{d.demo.up[0]?.title}</p><p className="under">{d.demo.up[0]?.team_name}</p><p className={'num' + (demoLeft < d.demo.hurry * 1e3 ? ' hurry' : '')} role="timer">{demoLeft > 0 ? left(demoLeft) : 'Time'}</p>{d.demo.paused != null && <p className="under">Paused</p>}{d.demo.next && <p className="under">{d.demo.up[1] ? `Next: ${d.demo.up[1].team_name || d.demo.up[1].title}` : 'Last one'}</p>}</>
      : scene == 'projects' ? <><p className="num">{d.projects}</p><p className="huge">{d.projects == 1 ? 'project handed in' : 'projects handed in'}</p>{d.taking && d.submit_by && <p className="under">Locks in {left(+new Date(d.submit_by) - now)}</p>}</>
      : scene == 'winners' ? d.winners.length ? <ol className="won">{d.winners.map((x: Row) => <li key={x.id}><span>{x.award}</span><b>{x.team_name || x.title}</b>{x.team_name && x.title != x.team_name && <small>{x.title}</small>}</li>)}</ol> : <p className="huge">And the winners are…</p>
      : scene == 'sponsors' && d.sponsors.length ? <><p className="kick">With thanks to</p><ul className="thanks">{d.sponsors.map((s: Row, i: number) => <li key={i}>{s.image ? <img src={pic(s.image, 600)} alt={s.title} /> : <b>{s.title}</b>}</li>)}</ul></>
      : scene == 'join' ? <div className="scan">{qr && <img src={qr} alt="" />}<div>{L.qr_title && <p className="huge">{L.qr_title}</p>}{L.qr_under && <p className="under">{L.qr_under}</p>}{wifi && <p className="under">Wi-Fi: <b>{wifi.name}</b>{wifi.pass && <>, password <b>{wifi.pass}</b></>}</p>}</div></div>
      : c ? <><p className="kick">{c.label}</p><p className={'num' + (c.to - now < L.hurry * 1e3 ? ' hurry' : '')} role="timer">{left(c.to - now)}</p>{c.place && <p className="under">{c.place}</p>}</> : <><p className="huge">{d.status == 'done' ? L.end || d.title : d.title}</p>{d.place && <p className="under">{d.place}</p>}</>}</div>
    <footer style={{ zoom: L.size / 100 }}>{L.ticker && main && scene != 'notices' ? <p>{main.text}</p> : <p>{L.people && d.arrived ? `${plural(d.arrived, 'person', 'people')} here` : d.place}</p>}{q.error && <span>Offline</span>}{!full && document.fullscreenEnabled && <button className="btn" onClick={() => box.current?.requestFullscreen()}>Full screen</button>}</footer></div>
}

// ---------- on the ticket, while the event is on
export function Day({ code }: { code: string }) {
  const b = '/public/ticket/' + encodeURIComponent(code), [every, setEvery] = useState(3e5), q = useApi(b + '/day', every), now = useNow(q.data?.now), [make, setMake] = useState(false), [ask, setAsk] = useState(false), d = q.data
  // on the free plan every refresh counts, so tickets ask rarely and there's a Refresh button; someone waiting for help still hears back soon.
  // days before or after the event, hardly anything changes
  const near = !d || d.status == 'live' || (d.status != 'done' && +new Date(d.starts_at) - now < 72e5)
  const waiting = !!d?.asks.some((a: Row) => a.status == 'open')
  useEffect(() => setEvery(d?.fast ? near ? 3e4 : 3e5 : waiting ? 6e4 : near ? 3e5 : 18e5), [near, waiting, d?.fast])
  if (!d) return null
  // the crew can keep their own timer off the tickets, and choose how many announcements people see there
  const c = count(d.timer?.tickets === false ? { ...d, timer: null } : d, now), open = d.asks.find((a: Row) => a.status == 'open'), live = d.status == 'live', lock = d.submit_by && +new Date(d.submit_by) - now
  const said = d.notices.filter((n: Row) => n.tickets !== false).sort((x: Row, y: Row) => +!!y.pin - +!!x.pin).slice(0, d.notice.tickets), wifi = d.wifi && <p className="wifi">Wi-Fi: <b>{d.wifi.name}</b>{d.wifi.pass && <> Password: <b>{d.wifi.pass}</b> <Copy text={d.wifi.pass}>Copy</Copy></>}{d.wifi.note && <small>{d.wifi.note}</small>}</p>
  if (!live && !d.agenda.length && !d.submits && !said.length) return null
  return <div className="day"><Updated at={q.at} part={b} />{c && (live || d.agenda.length > 0) && <section className="card tick"><p>{c.label}</p><b role="timer">{left(c.to - now)}</b>{c.place && <p>{c.place}</p>}</section>}
    {said.length > 0 && <section className="card"><h2>From the crew</h2><ul className="plain">{said.map((n: Row) => <li key={n.id}><b>{n.pin ? 'Pinned' : time(n.at)}</b> {n.text}</li>)}</ul></section>}
    {live && d.here ? <section className="card"><h2>Need something?</h2>{open ? <><p><b>{open.helper ? `${first(open.helper)} is on the way.` : 'The crew has your message.'}</b> {open.body}.{open.place && ` ${open.place}.`}</p><Busy className="btn line" run={() => act(`${b}/help/${open.id}/close`, 'POST', undefined, 'Glad that’s sorted.')}>It’s sorted</Busy></> : d.help ? <button className="btn" onClick={() => setAsk(true)}>Ask for help</button> : <p>Find anyone from the crew.</p>}
      {wifi}</section> : wifi && <section className="card">{wifi}</section>}
    {live && d.here && d.items.length > 0 && <section className="card"><h2>Meals and swag</h2><ul className="plain">{d.items.map((x: Row) => <li key={x.name}><b>{x.name}</b> {x.had >= x.each ? 'Collected' : x.had ? `${x.had} of ${x.each} collected` : x.closed ? 'Not out right now' : 'Show this ticket to collect it'}</li>)}</ul></section>}
    {(d.submits || d.project) && <section className="card"><h2>{d.project ? d.project.title : 'Your project'}</h2>{d.project && <p>{d.project.line}</p>}{d.submit_note && <p className="pre">{d.submit_note}</p>}
      {d.taking && (!d.project || d.submit_edit) ? <><p>{lock ? <>Locks in <b>{left(lock)}</b>. </> : ''}{d.project ? 'You can change it until then. Anyone on the team can.' : `One person hands it in for the whole team.${d.submit_edit ? ' A rough version now is safer than a perfect one late.' : ' It can’t be changed after that, so check it first.'}`}</p><button className="btn" onClick={() => setMake(true)}>{d.project ? 'Change it' : 'Hand it in'}</button></>
        : d.submits && !d.project && d.submit_from && +new Date(d.submit_from) > now ? <p>Opens in <b>{left(+new Date(d.submit_from) - now)}</b>.</p> : <p>{d.project ? 'It’s in, and locked.' : 'Time’s up. Talk to the crew if something went wrong.'}</p>}</section>}
    {d.agenda.length > 0 && <section className="card"><h2>The plan</h2><Agenda list={d.agenda} now={now} /></section>}
    {d.team.length > 1 && live && <section className="card"><h2>Your team</h2><ul className="plain">{d.team.map((m: Row, i: number) => <li key={i}><b>{m.name}</b> {m.here ? 'is here' : 'isn’t here yet'}</li>)}</ul></section>}
    {ask && <Panel title="What do you need?" close={() => setAsk(false)}><p>{d.help_intro || 'If someone is hurt or in danger, tell the nearest person first.'}</p><Form go="Send to the crew" init={{ topic: d.help_topics[0]?.name }} fields={[{ k: 'topic', label: 'What kind of help', type: 'select', req: true, opts: d.help_topics.map((x: Row) => [x.name, x.name]) }, { k: 'body', label: 'A few words', type: 'long' }, ...d.help_place ? [{ k: 'place', label: 'Where are you?', req: true, hint: 'A table number, or what you’re next to.' }] : []]} save={async v => { if (await act(b + '/help', 'POST', v, 'Sent. Stay where you are.')) setAsk(false) }} /></Panel>}
    {make && <Panel title={d.project ? 'Change your project' : 'Hand in your project'} close={() => setMake(false)}><Form go={d.project ? 'Save' : 'Hand it in'} init={d.project ? { ...d.project, tags: d.project.tags.join(', ') } : { publish: false }} fields={[{ k: 'title', label: 'Project name', req: true }, { k: 'line', label: 'What it does, in one line', req: true }, ...ASK.filter(f => d.fields[f.k] != 'off').map(f => ({ ...f, req: d.fields[f.k] == 'required' })), { k: 'publish', label: 'HWI can show this project on its website', type: 'check', hint: 'Your team name and what’s written here, not your names. The crew checks it first. Everyone on the team should be fine with it.' }]}
      save={async v => { const tags = [...new Set(String(v.tags ?? '').split(',').map((x: string) => x.trim()).filter(Boolean))]; if (tags.length > 8) return toast('Keep it to 8 things you made it with.', true); if (await act(b + '/project', 'PUT', { ...v, tags }, 'It’s in.')) setMake(false) }} /></Panel>}</div>
}

// ---------- a judge's own link
export function Judge({ code }: { code: string }) {
  const b = '/public/judge/' + encodeURIComponent(code), q = useApi(b), [open, setOpen] = useState<number | null>(null)
  return <Load q={q}>{d => { const done = d.list.filter((p: Row) => p.scores).length, p = d.list.find((x: Row) => x.id == open), next = (id: number) => { const i = d.list.findIndex((x: Row) => x.id == id), rest = [...d.list.slice(i + 1), ...d.list.slice(0, i)]; setOpen(rest.find((x: Row) => !x.scores)?.id ?? null); scrollTo(0, 0) }
    return <><T t="Judging" />{p ? <Score key={p.id} p={p} d={d} b={b} back={() => setOpen(null)} next={() => next(p.id)} /> : <><h1>{done && done == d.list.length ? 'All done. Thank you.' : `Hello, ${first(d.judge)}.`}</h1><p className="lead">{d.title}. You’ve scored {done} of {d.list.length}.{!d.open && ' Judging is closed right now.'}</p>
      <section className="card">{d.list.length ? <ul className="rows">{d.list.map((p: Row) => <li key={p.id}><button onClick={() => setOpen(p.id)}><Ring v={p.scores ? 1 : 0} /><b>{p.title}</b><span>{p.team_name}</span><span>{p.skip ? 'Skipped' : p.scores ? 'Scored' : ''}</span></button></li>)}</ul> : <Empty>No projects yet. They appear here as teams hand them in.</Empty>}</section></>}</> }}</Load>
}
function Score({ p, d, b, back, next }: { p: Row; d: Row; b: string; back: () => void; next: () => void }) {
  const [s, set] = useState<(number | null)[]>(() => d.criteria.map((_: Row, i: number) => p.scores?.[i] ?? null)), [note, setNote] = useState(p.note ?? ''), put = async (skip: boolean) => { if (!skip && s.some(x => x == null)) return toast('Score every line first.', true); if (await act(`${b}/${p.id}`, 'PUT', { scores: skip ? [] : s, note, skip }, skip ? 'Skipped.' : 'Saved.')) next() }
  return <><button className="link first" onClick={back}>All projects</button><h1>{p.title}</h1><p className="lead">{[p.line?.replace(/[.\s]+$/, ''), p.team_name && 'Team ' + p.team_name.replace(/^team /i, '')].filter(Boolean).join('. ')}</p><section className="card"><Built p={p} />
    {d.criteria.map((c: Row, i: number) => <fieldset className="mark" key={i} disabled={!d.open}><legend>{c.name}{c.weight > 1 && <small> counts {c.weight} times</small>}</legend><div className="rate">{Array.from({ length: 10 }, (_, n) => <label key={n}><input type="radio" name={'c' + i} checked={s[i] == n + 1} onChange={() => set(s.map((x, j) => j == i ? n + 1 : x))} /><span>{n + 1}</span></label>)}</div></fieldset>)}
    <div className="field"><label>Notes for the crew<small> optional</small><textarea rows={3} maxLength={1000} disabled={!d.open} value={note} onChange={x => setNote(x.target.value)} /></label></div>
    {d.open ? <div className="acts end"><Busy run={() => put(false)}>Save and go on</Busy><Sure ask="Skip this one?" run={() => put(true)}>I know this team</Sure></div> : <p className="hint">Judging is closed right now, so scores can’t change.</p>}</section></>
}

// ---------- what people built
const Card = ({ p, where }: { p: Row; where?: boolean }) => <li id={'p' + p.id}><A href={'/projects/' + p.id}>{p.award && <em>{p.award}</em>}<h2>{p.title}</h2><p>{p.line}</p><small>{[p.team_name, where && p.event].filter(Boolean).join(', ')}</small>{p.looking && <small className="seek">Looking for: {p.looking}</small>}</A></li>
export function Projects({ id }: { id?: string }) {
  const q = useApi<Row[]>('/public/projects'), [s, set] = useState(''), [seek, setSeek] = useState(false)
  return <Load q={q}>{(l: Row[]) => { const p = id && l.find(x => String(x.id) == id)
    if (id) return p ? <><T t={p.title} /><A className="link first" href="/projects">All projects</A><h1>{p.title}</h1><p className="lead">{p.line}</p><section className="card"><p className="sub">{p.award && <b>{p.award}</b>}<span>{p.team_name}</span><a href={'/e/' + p.slug}>{p.event}</a></p><Built p={p} />{(p.looking || p.contact) && <><h3>Join them</h3><p>{p.looking && <>They’re looking for: {p.looking}. </>}{p.contact && <>Reach them at {p.contact}.</>}</p></>}</section></> : <><T t="Project" /><h1>That project isn’t here.</h1><A className="btn" href="/projects">See the others</A></>
    const m = l.filter(p => (!seek || p.looking) && [p.title, p.line, p.team_name, p.event, ...p.tags].join(' ').toLowerCase().includes(s.toLowerCase()))
    return <><T t="Projects" /><h1>Built here.</h1>{l.length ? <><p className="lead">What teams made at our events.</p><div className="bar2"><input className="find" aria-label="Search projects" placeholder="A name, a team, or what it’s made with" value={s} onChange={x => set(x.target.value)} />{l.some(p => p.looking) && <div className="chips"><button aria-pressed={seek} onClick={() => setSeek(!seek)}>Looking for people</button></div>}</div><ul className="works">{m.map(p => <Card key={p.id} p={p} where />)}</ul>{!m.length && <Empty>Nothing matches that.</Empty>}</> : <><p className="lead">The first projects go up after our next hackathon.</p><A className="btn" href="/e">See what’s coming up</A></>}</> }}</Load>
}
export function Past() {
  const q = useApi<Row[]>('/public/past')
  return q.data?.length ? <section className="past"><h2>What we’ve done</h2><ul className="wall">{q.data.map(e => <li key={e.slug}><A href={'/e/' + e.slug}><h2>{e.title}</h2><p>{e.summary}</p><p><b>{date(e.starts_at)}</b><br />{[e.came && plural(e.came, 'person', 'people') + ' came', e.projects && plural(e.projects, 'project')].filter(Boolean).join(', ')}</p></A></li>)}</ul></section> : null
}
/** How it went, on the page of an event that's over. */
export function After({ slug }: { slug: string }) {
  const q = useApi(`/public/events/${slug}/after`), d = q.data; if (!d || !d.came && !d.winners.length && !d.projects.length) return null
  return <section className="after"><ul className="nums">{([[d.came, 'came'], [d.teams, 'teams'], [d.built, 'projects']] as [number, string][]).filter(x => x[0]).map(([n, t]) => <li key={t}><b>{n}</b>{n == 1 ? t.replace(/s$/, '') : t}</li>)}</ul>{d.winners.length > 0 && <><h2>Who won</h2><ol className="prizes">{d.winners.map((w: Row) => <li key={w.id}><b>{w.team_name || w.title}</b><p>{w.award}{w.team_name && w.title != w.team_name && `, for ${w.title}`}</p></li>)}</ol></>}{d.projects.length > 0 && <><h2>What they built</h2><ul className="works">{d.projects.map((p: Row) => <Card key={p.id} p={p} />)}</ul></>}</section>
}

// ---------- finding a team
const Pick = ({ label, v, set }: { label: string; v: string[]; set: (l: string[]) => void }) => <fieldset><legend>{label}</legend><div className="chips">{SKILLS.map(s => <button type="button" key={s} aria-pressed={v.includes(s)} onClick={() => set(v.includes(s) ? v.filter(x => x != s) : [...v, s])}>{s}</button>)}</div></fieldset>
const Someone = ({ s, good }: { s: Row; good?: boolean }) => { const [say, setSay] = useState(false), hu = useHuman()
  return <li><small>{s.kind == 'team' ? 'A team' : 'One person'}{good && ', a good fit for you'}</small><h3>{s.name}</h3>{s.about && <p>{s.about}</p>}{s.skills.length > 0 && <p className="tags">{s.skills.map((x: string) => <span key={x}>{x}</span>)}</p>}{s.needs.length > 0 && <p><small>Looking for {s.needs.join(', ')}</small></p>}<button className="btn line" onClick={() => setSay(true)}>Say hello</button>
    {say && <Panel title={`Say hello to ${s.name}`} close={() => setSay(false)}><p>We’ll email them your message and your email address, so they can reply. We don’t show theirs.</p><Form go="Send it" before={hu.box} fields={[{ k: 'name', label: 'Your name', req: true, auto: 'name' }, { k: 'email', label: 'Your email', type: 'email', req: true, auto: 'email' }, { k: 'message', label: 'Message', type: 'long', req: true, hint: 'What you’d like to build and what you’re good at. No links.' }]} save={async v => { try { await api(`/public/seekers/${s.id}/hello`, 'POST', v, hu.head()); toast('Sent. They’ll write back if it’s a match.'); setSay(false) } catch (e: any) { toast(e.message, true); hu.again() } }} /></Panel>}</li> }
export function FindTeam({ slug }: { slug: string }) {
  const q = useApi<Row[]>(`/public/events/${slug}/seekers`), [add, setAdd] = useState(false), [sent, setSent] = useState(false), [f, setF] = useState(''), [k, setK] = useState('person'), [skills, setS] = useState<string[]>([]), [needs, setN] = useState<string[]>([]), hu = useHuman(); if (!q.data) return null
  const l = q.data.filter(s => !f || s.skills.includes(f))
  return <section className="card finder" id="team"><h2>No team yet?</h2><p>Put up a card with what you’re good at, or say hello to someone who has one.</p><button className="btn" onClick={() => { setAdd(true); setSent(false) }}>Put up a card</button>
    {q.data.length > 0 && <><div className="chips"><button aria-pressed={!f} onClick={() => setF('')}>Everyone</button>{SKILLS.filter(s => q.data!.some(x => x.skills.includes(s))).map(s => <button key={s} aria-pressed={f == s} onClick={() => setF(s)}>{s}</button>)}</div><ul className="folks">{l.map(s => <Someone key={s.id} s={s} />)}</ul></>}
    {add && <Panel title={sent ? 'Check your email' : 'Put up a card'} close={() => setAdd(false)}>{sent ? <p>We sent you a private link. Open it to put your card up. Nothing shows until you do.</p> : <><div className="chips kinds"><button aria-pressed={k == 'person'} onClick={() => setK('person')}>I need a team</button><button aria-pressed={k == 'team'} onClick={() => setK('team')}>We need people</button></div>
      <Form go="Continue" before={<><Pick label={k == 'team' ? 'We already have' : 'I’m good at'} v={skills} set={setS} /><Pick label="Looking for" v={needs} set={setN} />{hu.box}</>} fields={[{ k: 'name', label: k == 'team' ? 'Team name' : 'First name', req: true, half: true }, { k: 'email', label: 'Email', type: 'email', req: true, half: true, auto: 'email', hint: 'Never shown to anyone.' }, { k: 'about', label: 'A line about you or your idea' }]} save={async v => { try { const r = await api(`/public/events/${slug}/seekers`, 'POST', { ...v, kind: k, skills, needs }, hu.head()); if (r.code) go('/find/' + r.code); else setSent(true) } catch (e: any) { toast(e.message, true); hu.again() } }} /></>}</Panel>}</section>
}
export function MyCard({ code }: { code: string }) {
  const b = '/public/seek/' + encodeURIComponent(code), q = useApi(b)
  return <Load q={q}>{d => { const fit = (s: Row) => s.skills.filter((x: string) => d.needs.includes(x)).length + s.needs.filter((x: string) => d.skills.includes(x)).length, l = [...d.others].sort((x, y) => fit(y) - fit(x))
    return <><T t="Your card" /><h1>{d.ok ? 'Your card is up.' : 'Put your card up?'}</h1><p className="lead">{d.title}. {d.ok ? 'People can say hello, and you’ll get it by email.' : 'People will see your name, what you’re good at and your line. Never your email.'}</p><section className="card"><h2>{d.name}</h2>{d.about && <p>{d.about}</p>}<p className="tags">{d.skills.map((x: string) => <span key={x}>{x}</span>)}</p>{d.needs.length > 0 && <p>Looking for {d.needs.join(', ')}</p>}<div className="acts">{d.ok ? <Busy className="btn line" run={() => act(b, 'PATCH', { ok: false }, 'It’s down. You can put it back any time.')}>I found a team, take it down</Busy> : <Busy run={() => act(b, 'PATCH', { ok: true }, 'It’s up.')}>Put it up</Busy>}<Copy text={location.href}>Copy this private link</Copy><Sure className="link" ask="Delete it for good?" run={async () => { if (await act(b, 'DELETE', undefined, 'Deleted.')) go('/e/' + d.slug) }}>Delete</Sure></div></section>
      {l.length > 0 && <section className="card finder"><h2>Who’s around</h2><ul className="folks">{l.map(s => <Someone key={s.id} s={s} good={fit(s) > 0} />)}</ul></section>}<div className="acts"><A className="btn" href={'/e/' + d.slug}>Register a team</A></div></> }}</Load>
}

// ---------- someone's own HWI page
const RANKS: [number, string][] = [[1, 'First one'], [3, 'Regular'], [5, 'Insider'], [10, 'Legend']]
export function My({ token }: { token?: string }) { return token ? <Pass token={token} /> : <AskPass /> }
function AskPass() {
  const [sent, setSent] = useState(false), hu = useHuman()
  return <><T t="My HWI" /><h1>{sent ? 'Check your email.' : 'Your HWI page'}</h1><p className="lead">{sent ? 'If you’ve been registered for something with us, a private link is on its way. It can take a few minutes.' : 'Every event you’ve been to, your tickets, your certificates and your year. No password needed.'}</p>{!sent && <section className="card"><Form go="Email me my link" before={hu.box} fields={[{ k: 'email', label: 'The email you register with', type: 'email', req: true, auto: 'email' }]} save={async v => { try { const r = await api('/public/my', 'POST', v, hu.head()); if (r.link) go(new URL(r.link).pathname); else setSent(true) } catch (e: any) { toast(e.message, true); hu.again() } }} /></section>}</>
}
function Pass({ token }: { token: string }) {
  const q = useApi('/public/my/' + encodeURIComponent(token)); if (q.error && !q.data) return <><T t="My HWI" /><h1>This link has run out.</h1><p className="lead">{q.error}</p><A className="btn" href="/my">Get a new link</A></>
  return <Load q={q}>{d => { const came: Row[] = d.went.filter((e: Row) => e.came), seen = new Set(came.map(e => e.id)), stamps = [...came, ...d.crewed.filter((e: Row) => !seen.has(e.id)).map((e: Row) => ({ ...e, crew: true }))].sort((a, b) => +new Date(b.starts_at) - +new Date(a.starts_at)), n = stamps.length, rank = RANKS.filter(r => n >= r[0]).at(-1), next = RANKS.find(r => n < r[0])
    const soon = d.went.filter((e: Row) => !e.came && ['approved', 'open', 'live'].includes(e.status)), certs = [...d.went, ...d.crewed].flatMap((e: Row) => e.certificates.map((c: Row) => ({ ...c, title: e.title })))
    return <><T t="My HWI" /><h1>{n ? `${first(d.name)}, ${plural(n, 'stamp')}.` : `Hello, ${first(d.name)}.`}</h1><p className="lead">{next ? `${rank && n > 1 ? `You’re a ${rank[1].toLowerCase()}. ` : ''}${plural(next[0] - n, 'more event')} until ${next[1]}.` : 'You’re a legend. There’s nothing left to unlock.'}</p>
      <section className="card"><h2>Passport</h2><ul className="stamps">{stamps.map(e => <li key={e.id} className={e.crew ? 'crewed' : ''}><A href={'/e/' + e.slug}><b>{e.title}</b><span>{e.crew ? 'Crew' : e.project?.award || 'Was there'}</span><time>{date(e.starts_at)}</time></A></li>)}{next && Array.from({ length: Math.min(4, next[0] - n) }, (_, i) => <li key={'x' + i} className="blank" aria-hidden="true" />)}</ul>{!n && <p>Your first stamp arrives when you check in at an event.</p>}</section>
      {soon.length > 0 && <section className="card"><h2>Coming up</h2><ul className="rows">{soon.map((e: Row) => <li key={e.id}><A href={'/t/' + e.ticket}><b>{e.title}</b><span>{when(e.starts_at)}</span><span>{e.seat == 'confirmed' ? 'Your ticket' : 'Waiting list'}</span></A></li>)}</ul></section>}
      {certs.length > 0 && <section className="card"><h2>Certificates</h2><ul className="rows">{certs.map((c: Row) => <li key={c.code}><A href={'/verify/' + c.code}><b>{c.title}</b><span>{c.note || (c.kind == 'participant' ? 'Took part' : c.kind)}</span></A></li>)}</ul></section>}
      {n > 0 && <Wrapped name={d.name} stamps={stamps} />}</> }}</Load>
}
function Wrapped({ name, stamps }: { name: string; stamps: Row[] }) {
  const years = [...new Set(stamps.map(e => new Date(e.starts_at).getFullYear()))], [y, setY] = useState(years[0]), [tone, setTone] = useState('black'), cv = useRef<HTMLCanvasElement>(null), l = stamps.filter(e => new Date(e.starts_at).getFullYear() == y), crew = l.filter(e => e.crew).length, mates = l.reduce((n, e) => n + (e.mates ?? 0), 0), built = l.filter(e => e.project).length, prize = l.map(e => e.project?.award).filter(Boolean)
  const text = [built && plural(built, 'project') + ' built', mates && plural(mates, 'teammate'), crew && plural(crew, 'event') + ' run as crew', ...prize].filter(Boolean).join('\n')
  useEffect(() => { if (cv.current) paint(cv.current, { size: 'story', tone, kind: 'count', big: String(l.length), title: `${l.length == 1 ? 'event' : 'events'} with HWI in ${y}`, text, foot: name }) }, [y, tone, text, l.length, name])
  return <section className="card wrapped"><div><h2>Your {y}</h2><p>One picture of your year with HWI, sized for a story.</p>{years.length > 1 && <div className="chips">{years.map(x => <button key={x} aria-pressed={x == y} onClick={() => setY(x)}>{x}</button>)}</div>}<div className="tones"><div className="chips">{Object.entries(TONES).map(([k, v]) => <button key={k} aria-pressed={k == tone} onClick={() => setTone(k)}><i style={{ background: v[1] }} />{v[0]}</button>)}</div></div><div className="acts"><Busy run={() => save(cv.current!, 'my-hwi-' + y).catch(e => toast(e.message, true))}>Download it</Busy></div></div><canvas ref={cv} role="img" aria-label={`${l.length} events with HWI in ${y}. ${text.replaceAll('\n', ', ')}`} /></section>
}
