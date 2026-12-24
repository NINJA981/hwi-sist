import { useState } from 'react'
import { Content, Poster } from './content'
import { A, Empty, Form, Head, Load, Panel, Ring, Sure, TeamTag, act, day0, due, plural, time, useApi, useClub, useMyTeams, useOpen, useOpts, when, type Field, type Row } from './ui'

export const STATUS: Record<string, [string, number]> = { todo: ['Not started', 0], doing: ['Doing', .4], review: ['Being checked', .75], done: ['Finished', 1] }
const NEXT: Row = { todo: 'doing', doing: 'review', review: 'done', done: 'todo' }
export const Tabs = ({ items, at }: { items: [string, string][]; at: string }) => <nav className="tabs" aria-label="Section">{items.map(([h, t]) => <A key={h} href={h} ref={h == at ? e => { if (e) e.parentElement!.scrollLeft = e.offsetLeft - 60 } : undefined} aria-current={h == at ? 'page' : undefined}>{t}</A>)}</nav>
export function Work({ sub }: { sub?: string }) {
  const c = useClub(); if (!c.can('club.view')) return <Tasks />
  return <><Tabs at={'/app/work' + (sub ? '/' + (sub == 'poster' ? 'content' : sub) : '')} items={[['/app/work', 'Tasks'], ['/app/work/calendar', 'Calendar'], ['/app/work/meetings', 'Meetings'], ['/app/work/content', 'Content Desk']]} />{sub == 'content' ? <Content /> : sub == 'poster' ? <Poster /> : sub == 'calendar' ? <Calendar /> : sub == 'meetings' ? <Meetings /> : <Tasks />}</>
}
const useTaskFields = (boss: boolean): Field[] => { const o = useOpts(), t = useMyTeams(); return [{ k: 'title', label: 'What needs doing?', req: true }, { k: 'notes', label: 'Details', type: 'long' }, ...(boss ? [{ k: 'assignee', label: 'Who’s on it', type: 'select', opts: o.people, half: true }, { k: 'team', label: 'Team', type: 'select', opts: t, half: true }] as Field[] : []), { k: 'due', label: 'Finish by', type: 'date', half: true }, { k: 'priority', label: 'How urgent', type: 'select', half: true, req: true, opts: [['low', 'Can wait'], ['normal', 'Normal'], ['high', 'Urgent']] }, { k: 'event_id', label: 'For an event', type: 'select', opts: o.events }] }
export function NewTask({ close, init = {} }: { close: () => void; init?: Row }) {
  const c = useClub(), boss = c.can('tasks.manage'), f = useTaskFields(boss)
  return <Panel title="New task" close={close}><Form go="Add task" fields={f} init={{ priority: 'normal', assignee: c.me.id, team: c.me.team, ...init }} save={async v => { if (await act('/tasks', 'POST', { ...v, ...(boss ? {} : { assignee: c.me.id, team: c.me.team }), ...(init.meeting_id ? { meeting_id: init.meeting_id } : {}) }, 'Added.')) close() }} /></Panel>
}
function Tasks() {
  const c = useClub(), q = useApi('/tasks'), [who, setWho] = useState('all'), [add, setAdd] = useState(false), [open, setOpen] = useOpen('task')
  return <><Head title="Tasks">{c.can('club.view') && <button className="btn" onClick={() => setAdd(true)}>New task</button>}</Head>
    <Load q={q}>{(all: Row[]) => { const list = all.filter(t => who == 'all' || (who == 'me' ? t.assignee == c.me.id : who == 'none' ? !t.assignee : t.team == who)); return <>
      <label className="filter">Showing <select value={who} onChange={e => setWho(e.target.value)}><option value="all">everything</option><option value="me">what’s mine</option><option value="none">what nobody has picked up</option>{c.teams.filter(t => t.active).map(t => <option key={t.id} value={t.id}>{t.name}</option>)}</select></label>
      <div className="board">{Object.entries(STATUS).map(([s, [name, v]]) => { const l = list.filter(t => t.status == s); return <section key={s}><h2><Ring v={v} size={22} />{name} <span>{l.length}</span></h2><ul>{l.map(t => { const d = due(t.due); return <li key={t.id} className={t.priority == 'high' && s != 'done' ? 'hot' : ''}><button className="tk" onClick={() => setOpen(t.id)}><b>{t.title}</b><span>{t.who ?? 'Nobody yet'}{d && s != 'done' && <em className={d.late ? 'late' : ''}>{d.text}</em>}</span><TeamTag id={t.team} />{t.checks.length > 0 && <span>{t.checks.filter((x: Row) => x.d).length} of {t.checks.length} steps</span>}</button><button className="adv" aria-label={`Move “${t.title}” to ${STATUS[NEXT[s]][0]}`} title={'Move to ' + STATUS[NEXT[s]][0]} onClick={() => act('/tasks/' + t.id, 'PATCH', { status: NEXT[s] }, 'Moved to ' + STATUS[NEXT[s]][0].toLowerCase() + '.')}><Ring v={v} size={30} /></button></li> })}</ul>{!l.length && <Empty>{s == 'done' ? 'Nothing finished in the last two months.' : 'Empty.'}</Empty>}</section> })}</div></> }}</Load>
    {add && <NewTask close={() => setAdd(false)} />}{open && <Task key={open} id={open} close={() => setOpen(null)} />}</>
}
function Task({ id, close }: { id: number; close: () => void }) {
  const c = useClub(), q = useApi('/tasks/' + id), boss = c.can('tasks.manage'), f = useTaskFields(boss), [edit, setEdit] = useState(false), [step, setStep] = useState(''), [msg, setMsg] = useState('')
  return <Panel title={q.data?.title ?? 'Task'} close={close}><Load q={q}>{t => { const may = t.can || t.mine, put = (b: Row, m?: string) => act('/tasks/' + id, 'PATCH', b, m)
    return edit ? <Form fields={f} init={t} save={async v => { if (await put(v, 'Saved.')) setEdit(false) }}><button type="button" className="btn line" onClick={() => setEdit(false)}>Cancel</button></Form> : <>
      <div className="steps" role="group" aria-label="Progress">{Object.entries(STATUS).map(([s, [n, v]]) => <button key={s} disabled={!may} aria-pressed={t.status == s} onClick={() => put({ status: s })}><Ring v={v} size={34} />{n}</button>)}</div>
      <dl className="facts"><dt>Who</dt><dd>{c.person(t.assignee)?.name ?? 'Nobody yet'}{!t.assignee && boss && <button className="link" onClick={() => put({ assignee: c.me.id })}>I’ll do it</button>}</dd><dt>Team</dt><dd><TeamTag id={t.team} /></dd><dt>Deadline</dt><dd>{due(t.due)?.text ?? 'None'}</dd>{t.event_id && <><dt>Event</dt><dd><A href={'/app/events/' + t.event_id}>{c.events.find(e => e.id == t.event_id)?.title ?? 'Open'}</A></dd></>}</dl>
      {t.notes && <p className="pre">{t.notes}</p>}
      <h3>Steps</h3><ul className="ticks">{t.checks.map((k: Row, i: number) => <li key={i}><label className="check"><input type="checkbox" disabled={!may} checked={k.d} onChange={() => put({ checks: t.checks.map((x: Row, j: number) => j == i ? { ...x, d: !x.d } : x) })} /><span>{k.t}</span></label>{may && <button className="link" aria-label={'Remove ' + k.t} onClick={() => put({ checks: t.checks.filter((_: Row, j: number) => j != i) })}>Remove</button>}</li>)}</ul>
      {may && <form className="one" onSubmit={async e => { e.preventDefault(); if (step.trim() && await put({ checks: [...t.checks, { t: step.trim(), d: false }] })) setStep('') }}><input aria-label="New step" placeholder="Break off a piece" value={step} onChange={e => setStep(e.target.value)} /><button className="btn line">Add</button></form>}
      <h3>Talk</h3><ul className="talk">{t.comments.map((m: Row) => <li key={m.id}><b>{m.name}</b> <small>{when(m.created_at)}</small>{(m.user_id == c.me.id || boss && t.can) && <> <Sure className="link" ask="Remove it?" run={() => act(`/tasks/${id}/comments/${m.id}`, 'DELETE', undefined, 'Removed.')}>Remove</Sure></>}<p className="pre">{m.body}</p></li>)}</ul>
      <form className="one" onSubmit={async e => { e.preventDefault(); if (msg.trim() && await act(`/tasks/${id}/comments`, 'POST', { body: msg.trim() })) setMsg('') }}><input aria-label="Comment" placeholder="Say something useful" value={msg} onChange={e => setMsg(e.target.value)} /><button className="btn line">Send</button></form>
      {t.can && <div className="acts end"><button className="btn line" onClick={() => setEdit(true)}>Edit</button><Sure ask="Delete it?" run={async () => { if (await act('/tasks/' + id, 'DELETE', undefined, 'Deleted.')) close() }}>Delete</Sure></div>}</> }}</Load></Panel>
}
const KIND: Row = { event: ['/app/events/', 'Event'], meeting: ['/app/work/meetings?meeting=', 'Meeting'], task: ['/app/work?task=', 'Your task'], interview: ['/app/people/recruiting?applicant=', 'Interview'], content: ['/app/work/content?post=', 'Post'] }
function Calendar() {
  const [m, setM] = useState(() => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), 1) }), start = new Date(m); start.setDate(1 - (m.getDay() + 6) % 7)
  const end = new Date(start); end.setDate(end.getDate() + 42); const q = useApi(`/calendar?from=${start.toISOString()}&to=${end.toISOString()}`), days = Array.from({ length: 42 }, (_, i) => { const d = new Date(start); d.setDate(d.getDate() + i); return d }), shift = (n: number) => setM(new Date(m.getFullYear(), m.getMonth() + n, 1)), c = useClub()
  return <><Head title={m.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })}><button className="btn line" onClick={() => shift(-1)}>Earlier</button><button className="btn line" onClick={() => { const d = new Date(); setM(new Date(d.getFullYear(), d.getMonth(), 1)) }}>This month</button><button className="btn line" onClick={() => shift(1)}>Later</button></Head>
    <Load q={q}>{(all: Row[]) => { const by = Map.groupBy(all, x => x.kind == 'task' ? x.at : day0(new Date(x.at))); return <ol className="cal">{['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map(d => <li key={d} className="dow" aria-hidden="true">{d}</li>)}{days.map(d => { const k = day0(d), l = by.get(k) ?? []; return <li key={k} className={(d.getMonth() != m.getMonth() ? 'off ' : '') + (k == day0() ? 'now ' : '') + (l.length ? '' : 'none')}><time dateTime={k}>{d.getDate()}<span> {d.toLocaleDateString('en-IN', { weekday: 'long' })}</span></time>{l.map(x => <A key={x.kind + x.id} href={KIND[x.kind][0] + x.id} className={'c-' + x.kind} style={{ ['--c' as any]: c.team(x.team)?.color ?? '#09090b' }}><b>{x.title}</b><small>{KIND[x.kind][1]}{x.kind != 'task' && ', ' + time(x.at)}</small></A>)}</li> })}</ol> }}</Load></>
}
function Meetings() {
  const c = useClub(), q = useApi('/meetings'), [open, setOpen] = useOpen('meeting'), [add, setAdd] = useState(false), teams = useMyTeams(), may = c.can('meetings.manage')
  const f: Field[] = [{ k: 'title', label: 'What’s it about?', req: true }, { k: 'starts_at', label: 'When', type: 'datetime', req: true, half: true }, { k: 'place', label: 'Where', half: true }, { k: 'team', label: 'Who should come', type: 'select', opts: c.me.all_teams ? [teams[0], ['leads', 'Club leads'], ...teams.slice(1)] : teams }, { k: 'agenda', label: 'What you’ll go through', type: 'long' }]
  return <><Head title="Meetings">{may && <button className="btn" onClick={() => setAdd(true)}>New meeting</button>}</Head>
    <Load q={q}>{(all: Row[]) => { const next = all.filter(m => +new Date(m.starts_at) > Date.now() - 72e5).reverse(), old = all.filter(m => !next.includes(m)), m = all.find(x => x.id == open), row = (m: Row) => <li key={m.id}><button onClick={() => setOpen(m.id)}><Ring v={m.minutes ? 1 : next.includes(m) ? .2 : .6} /><b>{m.title}</b><span>{m.invited?.length ? plural(m.invited.length, 'person', 'people') + ' invited, ' : m.leads ? 'Club leads, ' : ''}{when(m.starts_at)}{m.place && ', ' + m.place}</span><span>{next.includes(m) ? '' : m.minutes ? 'Written up' : 'No minutes yet'}</span></button></li>
      return <><section><h2>Coming up</h2><ul className="rows">{next.map(row)}</ul>{!next.length && <Empty>No meetings planned.</Empty>}</section><section><h2>Already happened</h2><ul className="rows">{old.map(row)}</ul>{!old.length && <Empty>None yet. Minutes will collect here.</Empty>}</section>{m && <Meeting key={m.id} m={m} fields={f} may={may && (c.me.all_teams || m.team == c.me.team || m.created_by == c.me.id)} close={() => setOpen(null)} />}</> }}</Load>
    {add && <Panel title="New meeting" close={() => setAdd(false)}><Form go="Add meeting" fields={f} init={{ team: c.me.all_teams ? null : c.me.team }} save={async v => { const r: any = await act('/meetings', 'POST', forLeads(v), 'Added. Now pick who’s invited.'); if (r) { setAdd(false); setOpen(r.id) } }} /></Panel>}</>
}
/** Club leads isn't a team, so it travels as its own flag. */
const forLeads = (v: Row) => v.team == 'leads' ? { ...v, team: null, leads: true } : { ...v, leads: false }
/** Google Calendar's own "new event" page, filled in. Saving it there sends the invites from the organiser's Gmail. */
const gcal = (m: Row, emails: string[]) => {
  const t = (d: Date) => d.toISOString().replace(/[-:]|\.\d{3}/g, ''), a = new Date(m.starts_at)
  const q = new URLSearchParams({ action: 'TEMPLATE', text: m.title, dates: `${t(a)}/${t(new Date(+a + 36e5))}`, details: [m.agenda, `Notes and attendance: ${location.origin}/app/work/meetings?meeting=${m.id}`].filter(Boolean).join('\n\n'), location: m.place || '', add: emails.join(',') })
  return 'https://calendar.google.com/calendar/render?' + q
}
/** Who a meeting is for: whole roles at once, or person by person, and the Google Calendar invite for them. */
function Invite({ m, may, put }: { m: Row; may: boolean; put: (b: Row, t?: string) => any }) {
  const c = useClub(), inv: number[] = m.invited ?? [], q = useApi<string[]>(`/meetings/${m.id}/emails?n=${inv.join('.')}`), set = (l: number[]) => put({ invited: [...new Set(l)] })
  const roleIds = (r: string) => c.people.filter(p => p.role == r).map(p => p.id), has = (r: string) => { const l = roleIds(r); return l.length > 0 && l.every(x => inv.includes(x)) }
  const roles = c.roles.filter(r => roleIds(r.id).length)
  return <><h3>Who’s invited</h3>
    {!inv.length && <p className="hint">{m.leads ? 'All club leads' : m.team ? 'Everyone in the team' : 'The whole club'}, until you pick people below.</p>}
    {may ? <>
      <p className="hint">Tap a role to invite everyone in it, then add or remove single people.</p>
      <div className="chips">{roles.map(r => <button key={r.id} aria-pressed={has(r.id)} onClick={() => set(has(r.id) ? inv.filter(x => !roleIds(r.id).includes(x)) : [...inv, ...roleIds(r.id)])}>{r.name}</button>)}</div>
      <div className="chips">{c.people.map(p => <button key={p.id} aria-pressed={inv.includes(p.id)} onClick={() => set(inv.includes(p.id) ? inv.filter(x => x != p.id) : [...inv, p.id])}>{p.name}</button>)}</div>
      {inv.length > 0 && <div className="acts"><Load q={q}>{(emails: string[]) => { return <a className="btn" href={gcal(m, emails)} target="_blank" rel="noreferrer">Send Google Calendar invite to {inv.length}</a> }}</Load><button className="link" onClick={() => set([])}>Clear</button></div>}
      {inv.length > 0 && <p className="hint">Opens Google Calendar with the meeting and everyone’s email filled in. Press Save there and Google sends the invites from your Gmail, with Yes, No and Maybe buttons.</p>}
    </> : inv.length > 0 && <p>{inv.map(x => c.person(x)?.name).filter(Boolean).join(', ')}</p>}</>
}
function Meeting({ m, fields, may, close }: { m: Row; fields: Field[]; may: boolean; close: () => void }) {
  const c = useClub(), [edit, setEdit] = useState(false), [task, setTask] = useState(false), put = (b: Row, t?: string) => act('/meetings/' + m.id, 'PATCH', b, t), inv: number[] = m.invited ?? [], people = c.people.filter(p => m.present.includes(p.id) || (inv.length ? inv.includes(p.id) : m.leads ? p.rank <= 3 : !m.team || p.team == m.team))
  if (task) return <NewTask init={{ meeting_id: m.id, team: m.team ?? c.me.team }} close={() => setTask(false)} />
  return <Panel title={m.title} close={close}>{edit ? <Form fields={fields} init={{ ...m, team: m.leads ? 'leads' : m.team }} save={async v => { if (await put(forLeads(v), 'Saved.')) setEdit(false) }}><button type="button" className="btn line" onClick={() => setEdit(false)}>Cancel</button></Form> : <><p>{when(m.starts_at)}{m.place && ', ' + m.place}. {inv.length ? <span className="team">{plural(inv.length, 'person', 'people')} invited</span> : m.leads ? <span className="team">Club leads</span> : <TeamTag id={m.team} />}</p>{m.agenda && <><h3>Agenda</h3><p className="pre">{m.agenda}</p></>}
    <Invite m={m} may={may} put={put} />
    <h3>Who came</h3>{may ? <div className="chips">{people.map(p => <button key={p.id} aria-pressed={m.present.includes(p.id)} onClick={() => put({ present: m.present.includes(p.id) ? m.present.filter((x: number) => x != p.id) : [...m.present, p.id] })}>{p.name}</button>)}</div> : <p>{m.present.map((x: number) => c.person(x)?.name).filter(Boolean).join(', ') || 'Not marked yet.'}</p>}
    <h3>Minutes</h3>{may ? <Form fields={[{ k: 'minutes', label: 'What was decided', type: 'long' }]} init={m} save={v => put(v, 'Minutes saved.')} go="Save minutes"><button type="button" className="btn line" onClick={() => setTask(true)}>Turn into a task</button></Form> : <p className="pre">{m.minutes || 'Not written yet.'}</p>}
    {may && <div className="acts end"><button className="btn line" onClick={() => setEdit(true)}>Edit</button><Sure ask="Delete this meeting?" run={async () => { if (await act('/meetings/' + m.id, 'DELETE', undefined, 'Deleted.')) close() }}>Delete</Sure></div>}</>}</Panel>
}

