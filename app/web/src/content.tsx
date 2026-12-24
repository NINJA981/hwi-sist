import { useEffect, useRef, useState } from 'react'
import { A, Busy, Copy, Empty, Form, Head, Input, Load, Panel, Ring, Sure, act, plural, toast, useApi, useClub, useOpen, useOpts, when, type Field, type Row } from './ui'
import { KINDS, SIZES, TONES, paint, pic, save, type Art } from './draw'

export const STAGE: Record<string, [string, number]> = { idea: ['Ideas', .05], draft: ['Being written', .3], review: ['Needs a yes', .6], approved: ['Ready to go out', .85], posted: ['Posted', 1] }
/** Name, the longest caption it takes, and where to go to post. */
const ON: Record<string, [string, number, (t: string) => string]> = {
  instagram: ['Instagram', 2200, () => 'https://www.instagram.com/'], linkedin: ['LinkedIn', 3000, () => 'https://www.linkedin.com/feed/?shareActive=true'], whatsapp: ['WhatsApp', 4000, t => 'https://wa.me/?text=' + encodeURIComponent(t)],
  youtube: ['YouTube', 5000, () => 'https://studio.youtube.com/'], x: ['X', 280, t => 'https://x.com/intent/post?text=' + encodeURIComponent(t)],
}
const WORDS = ['event', 'summary', 'date', 'time', 'place', 'seats', 'link', 'winners']
/** {words} in a caption become the event's own details, so they're right on the day it goes out. */
export function fillIn(text: string, e?: Row) {
  if (!e) return text
  const d = e.starts_at && new Date(e.starts_at), f = (o: Intl.DateTimeFormatOptions) => d ? new Intl.DateTimeFormat('en-IN', { ...o, timeZone: 'Asia/Kolkata' }).format(d) : ''
  const v: Row = { event: e.title, summary: e.summary, date: f({ weekday: 'long', day: 'numeric', month: 'long' }), time: f({ hour: 'numeric', minute: '2-digit' }), place: e.place, seats: String(e.seats), link: e.link, winners: e.winners }
  return text.replace(/\{(\w+)\}/g, (all, k) => v[k] || all)
}
const gaps = (t: string) => [...new Set(t.match(/\{\w+\}/g) ?? [])]

export function Content() {
  const c = useClub(), q = useApi('/content'), [open, setOpen] = useOpen('post'), [add, setAdd] = useState(false), [plan, setPlan] = useState(false), [ev, setEv] = useState(() => new URLSearchParams(location.search).get('event') ?? ''), o = useOpts(), lead = c.can('post.write')
  return <><Head title="Content Desk"><button className="btn" onClick={() => setAdd(true)}>New post</button>{lead && <button className="btn line" onClick={() => setPlan(true)}>Plan an event’s posts</button>}<A className="btn line" href="/app/work/poster">Poster maker</A></Head>
    <Load q={q}>{d => { const events = new Map<number, string>(d.list.filter((p: Row) => p.event_id).map((p: Row) => [p.event_id, p.event])), list: Row[] = d.list.filter((p: Row) => !ev || String(p.event_id) == ev), late = (p: Row) => p.stage != 'posted' && p.post_at && +new Date(p.post_at) < Date.now(), out = list.filter(p => p.stage == 'approved' && p.post_at && +new Date(p.post_at) < Date.now() + 864e5), now = d.list.find((p: Row) => p.id == open)
      return <>{(events.size > 0 || ev) && <label className="filter">Showing <select value={ev} onChange={x => setEv(x.target.value)}><option value="">every post</option>{ev && !events.has(+ev) && <option value={ev}>{c.events.find(e => String(e.id) == ev)?.title ?? 'that event'}</option>}{[...events].map(([id, t]) => <option key={id} value={id}>{t}</option>)}</select></label>}
        {out.length > 0 && <section className="next"><Ring v={.85} size={96} /><div><h2>{plural(out.length, 'post')} to put out</h2><p>{out.map(p => p.title).join(', ')}</p></div><div className="acts"><button className="btn" onClick={() => setOpen(out[0].id)}>Open the first</button></div></section>}
        {!d.list.length ? <Empty>Nothing planned yet. When an event is approved, its usual posts appear here with dates and first captions.</Empty> : <div className="board five">{Object.entries(STAGE).map(([s, [name, v]]) => { const l = list.filter(p => p.stage == s); if (s == 'posted') l.reverse(); return <section key={s}><h2><Ring v={v} size={22} />{name} <span>{l.length}</span></h2><ul>{l.map(p => <li key={p.id}><button className="tk" onClick={() => setOpen(p.id)}><b>{p.title}</b>{p.event && <span>{p.event}</span>}<span className={late(p) ? 'late' : ''}>{p.stage == 'posted' ? when(p.posted_at) : p.post_at ? when(p.post_at) : 'No date yet'}</span><span>{[p.platforms.map((k: string) => ON[k][0]).join(', '), p.who].filter(Boolean).join('. ')}</span></button></li>)}</ul>{!l.length && <Empty>Empty.</Empty>}</section> })}</div>}
        {now && <Post key={now.id} p={now} fill={d.fill.find((f: Row) => f.id == now.event_id)} close={() => setOpen(null)} />}{open && !now && <Panel title="That post isn’t here" close={() => setOpen(null)}><p>It may have been deleted, or it went out a long time ago.</p></Panel>}</> }}</Load>
    {add && <Panel title="New post" close={() => setAdd(false)}><p>An idea is enough. Captions and pictures come next.</p><Form go="Add it" init={{ event_id: Number(ev) || null }} fields={[{ k: 'title', label: 'What’s it about?', req: true }, { k: 'brief', label: 'What should it show?', type: 'long' }, { k: 'event_id', label: 'For an event', type: 'select', opts: o.events }, { k: 'post_at', label: 'When it goes out', type: 'datetime' }]} save={async v => { const r: any = await act('/content', 'POST', v, 'Added.'); if (r) { setAdd(false); setOpen(r.id) } }} /></Panel>}
    {plan && <Panel title="Plan an event’s posts" close={() => setPlan(false)}><p>Adds eight usual posts, from the announcement to the recap, each with a date and a first caption. Any the event already has are left alone.</p><Form go="Plan them" fields={[{ k: 'id', label: 'Event', type: 'select', req: true, opts: c.events.map(e => [e.id, e.title]) }]} save={async v => { const r: any = await act(`/events/${v.id}/content-plan`, 'POST'); if (r) { toast(r.added ? `Planned ${plural(r.added, 'post')}.` : 'Nothing to add. They’re all here, or their dates have passed.'); setPlan(false); setEv(String(v.id)) } }} /></Panel>}</>
}
function Post({ p, fill, close }: { p: Row; fill?: Row; close: () => void }) {
  const c = useClub(), o = useOpts(), lead = c.can('post.write'), [on, setOn] = useState<string[]>(p.platforms), [cap, setCap] = useState<Row>(p.captions), [v, set] = useState<Row>(p), [at, setAt] = useState<string>(p.platforms[0] ?? ''), [dirty, setDirty] = useState(false), box = useRef<HTMLTextAreaElement>(null)
  const up = (b: Row) => { set({ ...v, ...b }); setDirty(true) }, tab = on.includes(at) ? at : on[0], text = cap[tab] ?? '', shown = fillIn(text, fill), max = tab ? ON[tab][1] : 0, locked = p.stage == 'posted' && !lead
  const f = (x: Field) => <Input f={x} v={v[x.k] ?? ''} set={n => up({ [x.k]: n })} />
  const keep = async () => { const r = await act('/content/' + p.id, 'PATCH', { title: v.title, brief: v.brief, drive: (v.drive ?? '').trim(), owner: v.owner ? Number(v.owner) : null, event_id: v.event_id ? Number(v.event_id) : null, platforms: on, captions: cap, ...(v.post_at !== p.post_at ? { post_at: v.post_at || null } : {}) }, p.stage == 'approved' && !lead ? 'Saved. A lead needs to look at it again.' : 'Saved.'); if (r) setDirty(false); return r }
  const move = async (to: string, said: string) => { if (dirty && !await keep()) return; await act(`/content/${p.id}/move`, 'POST', { to }, said) }
  const word = (w: string) => { const e = box.current, i = e?.selectionStart ?? text.length, j = e?.selectionEnd ?? i; setCap({ ...cap, [tab]: text.slice(0, i) + `{${w}}` + text.slice(j) }); setDirty(true) }
  return <Panel wide title={p.title} close={close}><p className="sub"><Ring v={STAGE[p.stage][1]} /><b>{STAGE[p.stage][0]}</b>{p.approver && <span>Approved by {p.approver}</span>}{p.posted_at && <span>Went out {when(p.posted_at)}</span>}</p>
    {p.stage == 'approved' && <Kit p={p} fill={fill} />}
    <div className="cols"><div className="form">{locked ? <p className="hint">This is out. A lead can still change it.</p> : null}
      {f({ k: 'title', label: 'What it’s about', req: true })}{f({ k: 'brief', label: 'What it should show', type: 'long' })}
      <div className="field"><label htmlFor="drive">Picture or video in Google Drive</label><input id="drive" type="url" placeholder="https://drive.google.com/…" value={v.drive} onChange={x => up({ drive: x.target.value })} /><small className="hint">The file stays in Drive. Share it with “Anyone with the link” to see it here.</small></div>
      <div className="field half"><label htmlFor="at">Goes out</label><input id="at" type="datetime-local" value={stamp(v.post_at)} onChange={x => up({ post_at: x.target.value ? new Date(x.target.value).toISOString() : null })} />{p.before != null && <small className="hint">Follows the event’s date until you change it.</small>}</div>{f({ k: 'owner', label: 'Who’s on it', type: 'select', half: true, opts: o.people })}{f({ k: 'event_id', label: 'For an event', type: 'select', opts: o.events })}</div>
      <div><h3 className="first">Where it goes</h3><div className="chips">{Object.entries(ON).map(([k, x]) => <button type="button" key={k} aria-pressed={on.includes(k)} onClick={() => { setOn(on.includes(k) ? on.filter(y => y != k) : [...on, k]); setAt(k); setDirty(true); if (!cap[k] && tab && cap[tab]) setCap({ ...cap, [k]: cap[tab] }) }}>{x[0]}</button>)}</div>
        {tab && <><nav className="tabs mini" aria-label="Caption for">{on.map(k => <button key={k} type="button" aria-current={k == tab ? 'page' : undefined} onClick={() => setAt(k)}>{ON[k][0]}</button>)}</nav>
          <div className="field"><label htmlFor="cap">Caption for {ON[tab][0]}</label><textarea id="cap" ref={box} rows={8} value={text} onChange={x => { setCap({ ...cap, [tab]: x.target.value }); setDirty(true) }} /><small className={'hint' + (shown.length > max ? ' late' : '')}>{shown.length} of {max.toLocaleString('en-IN')} characters</small></div>
          {fill ? <><p className="hint">Tap to add a detail that fills itself in:</p><div className="chips words">{WORDS.map(w => <button type="button" key={w} onClick={() => word(w)}>{w}</button>)}</div></> : gaps(text).length > 0 && <p className="hint">Pick an event and save, and {gaps(text).join(', ')} will fill in.</p>}
          <Look p={{ ...p, drive: v.drive }} name={ON[tab][0]} text={shown} /></>}</div></div>
    <div className="acts end">{!locked && <Busy disabled={!dirty} className={dirty ? 'btn' : 'btn line'} run={keep}>{dirty ? 'Save' : 'Saved'}</Busy>}
      {['idea', 'draft'].includes(p.stage) && <Busy className="btn line" run={() => move('review', 'Sent for a yes.')}>Ask for a yes</Busy>}{p.stage != 'approved' && p.stage != 'posted' && lead && <Busy className="btn line" run={() => move('approved', 'Approved.')}>Approve</Busy>}
      {['review', 'approved'].includes(p.stage) && <Busy className="btn line" run={() => move('draft', 'Back to writing.')}>Send back</Busy>}{p.stage == 'posted' && lead && <Sure ask="It isn’t out after all?" run={() => move('approved', 'Back in the queue.')}>Take it back</Sure>}<A className="btn line" href={'/app/work/poster?post=' + p.id}>Make a poster</A>
      {(lead || p.created_by == c.me.id) && <Sure ask="Delete it?" run={async () => { if (await act('/content/' + p.id, 'DELETE', undefined, 'Deleted.')) close() }}>Delete</Sure>}</div>
    <Talk id={p.id} /></Panel>
}
const stamp = (v?: string | null) => { if (!v) return ''; const d = new Date(v); return new Date(+d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 16) }
/** Roughly how it will look in a feed: picture first, then the first lines. */
function Look({ p, name, text }: { p: Row; name: string; text: string }) {
  const src = pic(p.drive, 800), [bad, setBad] = useState(false); useEffect(() => setBad(false), [src])
  return <figure className="feed"><figcaption>{name} preview</figcaption>{src && src != p.drive && !bad ? <img src={src} alt="" onError={() => setBad(true)} /> : <div className="nopic">{!p.drive ? 'No picture yet' : bad ? 'Drive won’t show this. Check that anyone with the link can view it.' : 'This link opens in Drive'}</div>}<p className="pre">{text || 'No caption yet.'}</p></figure>
}
/** Everything needed at the moment of posting, in order, for one thumb. */
function Kit({ p, fill }: { p: Row; fill?: Row }) {
  const left = p.platforms.flatMap((k: string) => gaps(fillIn(p.captions[k] ?? '', fill))), [links, set] = useState<Row>(p.links)
  return <section className="kit"><h2>Put it out</h2>{left.length > 0 && <p className="late">Nothing filled in {[...new Set(left)].join(', ')}. Fix that in the caption before you post.</p>}
    <ol>{p.drive && <li><b>Get the picture</b><a className="btn line" href={p.drive} target="_blank" rel="noopener noreferrer">Open in Drive</a></li>}
      {p.platforms.map((k: string) => { const t = fillIn(p.captions[k] ?? '', fill); return <li key={k}><b>{ON[k][0]}</b><Copy text={t}>Copy caption</Copy><a className="btn line" href={ON[k][2](t)} target="_blank" rel="noopener noreferrer">Open {ON[k][0]}</a><input type="url" aria-label={`Link to the ${ON[k][0]} post`} placeholder="Paste the post’s link after (optional)" value={links[k] ?? ''} onChange={x => set({ ...links, [k]: x.target.value.trim() })} /></li> })}</ol>
    <Busy run={async () => { const l = Object.fromEntries(Object.entries(links).filter(([, x]) => x)); if (Object.keys(l).length && !await act('/content/' + p.id, 'PATCH', { links: l })) return; await act(`/content/${p.id}/move`, 'POST', { to: 'posted' }, 'It’s out. Nice one.') }}>It’s posted</Busy></section>
}
function Talk({ id }: { id: number }) {
  const q = useApi(`/content/${id}/talk`), [msg, set] = useState('')
  return <><h3>Talk</h3><Load q={q}>{(l: Row[]) => <ul className="talk">{l.map(m => <li key={m.id}><b>{m.name}</b> <small>{when(m.created_at)}</small><p className="pre">{m.body}</p></li>)}</ul>}</Load><form className="one" onSubmit={async e => { e.preventDefault(); if (msg.trim() && await act(`/content/${id}/talk`, 'POST', { body: msg.trim() })) set('') }}><input aria-label="Comment" placeholder="What should change?" value={msg} onChange={e => set(e.target.value)} /><button className="btn line">Send</button></form></>
}

/** Makes a poster on this device. The photo never leaves the browser, and nothing is stored on the site. */
export function Poster() {
  const q = useApi('/content'), id = Number(new URLSearchParams(location.search).get('post')) || 0
  return <><Head title="Poster maker"><A className="btn line" href={'/app/work/content' + (id ? '?post=' + id : '')}>Back to the Content Desk</A></Head><p className="hint">Download the picture, put it in Google Drive, then paste its link on the post. Nothing is saved on the site.</p><Load q={q}>{d => <Maker key={id} d={d} id={id} />}</Load></>
}
function Maker({ d, id }: { d: Row; id: number }) {
  const p = d.list.find((x: Row) => x.id == id), start = (ev?: Row, t?: string): Partial<Art> => ({ title: ev ? fillIn(t && /winner/i.test(t) ? 'The winners' : '{event}', ev) : t ?? 'Something’s coming', text: ev ? t && /winner/i.test(t) ? ev.winners || 'First prize: Team name' : ev.summary : '', foot: ev ? fillIn('{date}, {time}\n{place}', ev) : '' })
  const ev0 = d.fill.find((f: Row) => f.id == p?.event_id), days = p?.title.match(/three|two|tomorrow|today/i)?.[0].toLowerCase()
  const [a, set] = useState<Art>(() => ({ size: 'post', tone: 'yellow', kind: days ? 'count' : /winner/i.test(p?.title ?? '') ? 'list' : 'title', big: ({ three: '3 days', two: '2 days', tomorrow: '1 day', today: 'Today' } as Row)[days ?? ''] ?? '3 days', photo: null, shade: .55, ...start(ev0, p?.title) } as Art)), cv = useRef<HTMLCanvasElement>(null), up = (b: Partial<Art>) => set(o => ({ ...o, ...b }))
  useEffect(() => { if (cv.current) paint(cv.current, a) }, [a])
  const T = (k: 'title' | 'big' | 'text' | 'foot', label: string, long = false) => <div className="field"><label>{label}{long ? <textarea rows={3} value={a[k]} onChange={x => up({ [k]: x.target.value })} /> : <input value={a[k]} onChange={x => up({ [k]: x.target.value })} />}</label></div>
  const chips = (k: 'size' | 'tone' | 'kind', l: [string, string, string?][]) => <div className="chips">{l.map(([v, n, c]) => <button type="button" key={v} aria-pressed={a[k] == v} onClick={() => up({ [k]: v })}>{c && <i style={{ background: c }} />}{n}</button>)}</div>
  return <div className="studio poster"><div className="form">{d.fill.length > 0 && <label className="field">Fill in from an event<select value="" onChange={x => { const e = d.fill.find((f: Row) => String(f.id) == x.target.value); if (e) up(start(e, a.kind == 'list' ? 'winners' : undefined)) }}><option value="">Pick an event…</option>{d.fill.map((f: Row) => <option key={f.id} value={f.id}>{f.title}</option>)}</select></label>}
    <fieldset><legend>Kind</legend>{chips('kind', Object.entries(KINDS) as any)}</fieldset><fieldset><legend>Size</legend>{chips('size', Object.entries(SIZES).map(([k, v]) => [k, v[0]]))}</fieldset><fieldset className="tones"><legend>Colour</legend>{chips('tone', Object.entries(TONES).map(([k, v]) => [k, v[0], v[1]]))}</fieldset>
    {a.kind == 'count' && T('big', 'The big number')}{T('title', 'Headline', true)}{T('text', a.kind == 'list' ? 'The list, one a line' : 'A line or two', true)}{T('foot', 'At the bottom', true)}
    <div className="field"><label>Photo behind it<input type="file" accept="image/*" onChange={async x => { const f = x.target.files?.[0]; if (f) await createImageBitmap(f).then(photo => up({ photo }), () => toast('That file isn’t a picture we can open.', true)) }} /></label></div>
    {a.photo && <><label className="field">How dark the photo is<input type="range" min="0" max=".85" step=".05" value={a.shade} onChange={x => up({ shade: +x.target.value })} /></label><button type="button" className="link" onClick={() => up({ photo: null })}>Take the photo out</button></>}
    <div className="acts"><Busy run={() => save(cv.current!, a.title + '-' + a.size).catch(e => toast(e.message, true))}>Download the picture</Busy></div></div>
    <div className="look"><canvas ref={cv} role="img" aria-label={`Poster: ${a.title}`} /></div></div>
}
