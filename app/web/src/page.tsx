import { useState, type ReactNode } from 'react'
import { Empty, Fold, act, plural, type Row } from './ui'
import { EventView, Register } from './public'

/** The kinds of section a public page can have, and what each entry in one asks for. */
const KINDS: Record<string, { name: string; title: string; hint: string; item?: [string, string, ('short' | 'long' | 'url' | 'day')?][] }> = {
  text: { name: 'Text', title: '', hint: 'A heading and a few paragraphs.' },
  schedule: { name: 'Schedule', title: 'Schedule', hint: 'What happens when. On a multi-day event, pick the day for each.', item: [['time', 'Time'], ['title', 'What'], ['text', 'Details', 'long'], ['day', 'Day', 'day']] },
  people: { name: 'People', title: 'Speakers', hint: 'Speakers, judges, mentors or hosts.', item: [['title', 'Name'], ['text', 'Role or one line'], ['image', 'Photo link', 'url'], ['link', 'Profile link', 'url']] },
  prizes: { name: 'Prizes', title: 'Prizes', hint: '', item: [['title', 'Prize'], ['text', 'What it is', 'long']] },
  faq: { name: 'Questions and answers', title: 'Questions people ask', hint: '', item: [['title', 'Question'], ['text', 'Answer', 'long']] },
  sponsors: { name: 'Sponsors and partners', title: 'With thanks to', hint: 'A logo if you have a link to one, otherwise the name.', item: [['title', 'Name'], ['image', 'Logo link', 'url'], ['link', 'Website', 'url']] },
  gallery: { name: 'Photos', title: 'Photos', hint: 'Google Drive links work, once each photo is shared with “Anyone with the link”.', item: [['image', 'Photo link', 'url'], ['title', 'What it shows']] },
  links: { name: 'Buttons', title: '', hint: 'Rulebook, WhatsApp group, problem statements…', item: [['title', 'Button text'], ['link', 'Link', 'url']] },
  contact: { name: 'Contact', title: 'Questions? Ask us', hint: '', item: [['title', 'Name'], ['text', 'Phone or email']] },
}
const TONES: [string, string, string][] = [['yellow', 'Yellow', '#fac800'], ['white', 'White', '#ffffff'], ['black', 'Black', '#09090b'], ['blue', 'Blue', '#2747f5'], ['green', 'Green', '#007d52'], ['pink', 'Pink', '#ff7ab8']]
const HIDE: [string, string][] = [['when', 'When'], ['place', 'Where'], ['teams', 'Team size'], ['seats', 'Seats left'], ['about', 'About the event']]
const USUAL = ['schedule', 'prizes', 'faq', 'contact']

const move = <T,>(l: T[], i: number, d: number) => { const n = [...l], j = i + d; if (j < 0 || j >= n.length) return n; [n[i], n[j]] = [n[j], n[i]]; return n }
const Arrows = ({ i, n, set, label }: { i: number; n: number; set: (d: number) => void; label: string }) => <span className="arrows"><button type="button" className="quiet" disabled={!i} onClick={() => set(-1)} aria-label={`Move ${label} up`}>↑</button><button type="button" className="quiet" disabled={i == n - 1} onClick={() => set(1)} aria-label={`Move ${label} down`}>↓</button></span>
const Box = ({ label, children, wide }: { label: string; children: ReactNode; wide?: boolean }) => <div className={'field' + (wide ? '' : ' half')}><label>{label}{children}</label></div>

/** Side by side: what to change on the left, the page as people will see it on the right. */
function Studio({ e, draft, dirty, save, children }: { e: Row; draft: Row; dirty: boolean; save: () => any; children: ReactNode }) {
  const [busy, set] = useState(false), [see, setSee] = useState(false)
  return <div className={'studio ' + (see ? 'at-look' : 'at-edit')}><div className="chips flip" role="group" aria-label="Edit or preview"><button type="button" aria-pressed={!see} onClick={() => setSee(false)}>Edit</button><button type="button" aria-pressed={see} onClick={() => setSee(true)}>Preview</button></div><div className="edit">{children}<div className="savebar"><button className="btn" disabled={!dirty || busy} onClick={async () => { set(true); try { await save() } finally { set(false) } }}>{busy ? 'Saving…' : dirty ? 'Save changes' : 'Saved'}</button>{dirty && <span className="hint">Not saved yet. The preview shows it as it will be.</span>}</div></div>
    <div className="look" aria-label="Preview"><p className="hint">Preview{['draft', 'proposed'].includes(e.status) ? '. The real page goes up once the event is approved.' : <>. <a href={'/e/' + e.slug} target="_blank">Open the real page</a></>}</p><div className="pub preview"><main><EventView draft e={draft} card={<><h2>{draft.page?.hide?.includes('seats') ? 'Register' : `${draft.capacity || 0} seats`}</h2><Register key={draft.team_min + ':' + draft.team_max} e={{ ...draft, seats_left: draft.capacity || 1 }} done={() => {}} preview /></>} /></main></div></div></div>
}

export function PageEditor({ e }: { e: Row }) {
  const [p, set] = useState<Row>(() => ({ tone: 'yellow', cover: '', hide: [], button: '', blocks: [], ...e.page })), [dirty, setDirty] = useState(false), [add, setAdd] = useState(''), [at, setAt] = useState<number | null>(null)
  const up = (b: Row) => { set({ ...p, ...b }); setDirty(true) }, blocks: Row[] = p.blocks, setB = (l: Row[]) => up({ blocks: l }), upB = (i: number, b: Row) => setB(blocks.map((x, j) => j == i ? { ...x, ...b } : x))
  const make = (type: string) => ({ type, title: KINDS[type].title, body: '', items: KINDS[type].item ? [{}] : [] })
  return <Studio e={e} draft={{ ...e, page: p }} dirty={dirty} save={async () => { if (await act('/events/' + e.id, 'PATCH', { page: p }, 'Page saved.')) setDirty(false) }}>
    <section><h2>Look</h2><div className="form">
      <fieldset className="tones"><legend>Colour</legend><div className="chips">{TONES.map(([k, n, c]) => <button type="button" key={k} aria-pressed={p.tone == k} onClick={() => up({ tone: k })}><i style={{ background: c }} />{n}</button>)}</div></fieldset></div>
      <Fold title="Cover, button and details" note={[p.cover && 'Cover', p.button && `“${p.button}”`, p.hide.length > 0 && `${p.hide.length} hidden`].filter(Boolean).join(', ') || 'As usual'}><div className="form"><Box label="Cover picture link" wide><input type="url" placeholder="https://… a wide picture already online" value={p.cover} onChange={x => up({ cover: x.target.value.trim() })} /></Box>
      <Box label="Register button says"><input placeholder="Register" maxLength={40} value={p.button} onChange={x => up({ button: x.target.value })} /></Box>
      <fieldset><legend>Show at the top</legend>{HIDE.map(([k, n]) => <label key={k} className="check half"><input type="checkbox" checked={!p.hide.includes(k)} onChange={x => up({ hide: x.target.checked ? p.hide.filter((h: string) => h != k) : [...p.hide, k] })} /><span>{n}</span></label>)}</fieldset></div>
      <p className="hint">The name, one-line summary and “About the event” come from the Plan tab.</p></Fold></section>
    <section><h2>Sections</h2>{!blocks.length && <><Empty>Nothing below the description yet. Add what people need to decide and to turn up ready. The usual ones are a schedule, prizes, questions and a contact.</Empty><button type="button" className="btn line" onClick={() => setB(USUAL.map(make))}>Add the usual sections</button></>}
      {blocks.map((b, i) => { const k = KINDS[b.type]; return <Fold key={i} open={at == i} set={o => setAt(o ? i : null)} dim={b.hidden} title={b.title || k.name} note={[b.title && b.title != k.name && k.name, k.item && plural(b.items.length, 'entry', 'entries'), b.hidden && 'hidden'].filter(Boolean).join(', ')}><div className="row"><Arrows i={i} n={blocks.length} set={d => { setB(move(blocks, i, d)); setAt(i + d) }} label={b.title || k.name} /><label className="check"><input type="checkbox" checked={!b.hidden} onChange={x => upB(i, { hidden: !x.target.checked })} /><span>Show</span></label><button type="button" className="link" onClick={() => { setB(blocks.filter((_, j) => j != i)); setAt(null) }}>Remove</button></div>
        {k.hint && <p className="hint">{k.hint}</p>}<Box label="Heading" wide><input maxLength={120} value={b.title} onChange={x => upB(i, { title: x.target.value })} /></Box>
        <Box label={k.item ? 'A few words first (optional)' : 'Text'} wide><textarea rows={k.item ? 2 : 6} value={b.body} onChange={x => upB(i, { body: x.target.value })} /></Box>{!k.item && <p className="hint">A blank line starts a new paragraph. Lines starting with “- ” become a list.</p>}
        {k.item && <><ol className="items">{b.items.map((it: Row, j: number) => <li key={j}><div className="row"><b>{j + 1}</b><Arrows i={j} n={b.items.length} set={d => upB(i, { items: move(b.items, j, d) })} label={'entry ' + (j + 1)} /><button type="button" className="link" onClick={() => upB(i, { items: b.items.filter((_: Row, n: number) => n != j) })}>Remove</button></div>
          <div className="form">{k.item!.filter(f => f[2] != 'day' || e.days?.length > 1).map(([f, label, t]) => { const set1 = (v: any) => upB(i, { items: b.items.map((x: Row, n: number) => n == j ? { ...x, [f]: v } : x) })
            return <Box key={f} label={label} wide={t == 'long'}>{t == 'long' ? <textarea rows={2} value={it[f] ?? ''} onChange={x => set1(x.target.value)} /> : t == 'day' ? <select value={it.day ?? 0} onChange={x => set1(Number(x.target.value))}>{e.days.map((d: Row, n: number) => <option key={n} value={n}>{d.label || `Day ${n + 1}`}</option>)}</select> : <input type={t == 'url' ? 'url' : 'text'} placeholder={t == 'url' ? 'https://…' : undefined} value={it[f] ?? ''} onChange={x => set1(t == 'url' ? x.target.value.trim() : x.target.value)} />}</Box> })}</div></li>)}</ol>
          <button type="button" className="btn line" onClick={() => upB(i, { items: [...b.items, b.type == 'schedule' && b.items.length ? { day: b.items.at(-1).day } : {}] })}>Add {b.type == 'faq' ? 'a question' : 'another'}</button></>}</Fold> })}
      <div className="one"><select aria-label="Kind of section" value={add} onChange={x => setAdd(x.target.value)}><option value="">Add a section…</option>{Object.entries(KINDS).map(([k, v]) => <option key={k} value={k}>{v.name}</option>)}</select><button type="button" className="btn" disabled={!add} onClick={() => { setB([...blocks, make(add)]); setAt(blocks.length); setAdd('') }}>Add</button></div></section>
  </Studio>
}

export const QTYPES: [string, string][] = [['short', 'One line'], ['long', 'A few lines'], ['choice', 'Pick one'], ['many', 'Pick any'], ['yes', 'Tick box (like agreeing to rules)'], ['email', 'Email'], ['phone', 'Phone number'], ['number', 'Number'], ['date', 'Date'], ['url', 'Link'], ['note', 'Just text, no answer']]
/** Edits a list of questions. per: offer asking each person in a team separately. */
export function QuestionList({ q, set, types = QTYPES, per }: { q: Row[]; set: (q: Row[]) => void; types?: [string, string][]; per?: boolean }) {
  const up = (i: number, b: Row) => set(q.map((x, j) => j == i ? { ...x, ...b } : x)), [at, setAt] = useState<number | null>(null)
  return <>{q.map((x, i) => <Fold key={i} open={at == i} set={o => setAt(o ? i : null)} title={x.label || (x.type == 'note' ? 'New text' : 'New question')} note={[QTYPES.find(t => t[0] == x.type)?.[1].replace(/ \(.*/, ''), x.required && 'required', per && x.per == 'person' && 'each person'].filter(Boolean).join(', ')}><div className="form"><div className="row"><Arrows i={i} n={q.length} set={d => { set(move(q, i, d)); setAt(i + d) }} label={x.label || 'this question'} /><button type="button" className="link" onClick={() => { set(q.filter((_, j) => j != i)); setAt(null) }}>Remove</button></div>
    <Box label={x.type == 'note' ? 'Heading' : 'What to ask'} wide><input required value={x.label} onChange={e => up(i, { label: e.target.value })} /></Box>
    <Box label="Kind of answer"><select value={x.type} onChange={e => up(i, { type: e.target.value })}>{types.map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></Box>
    {x.type != 'note' && <label className="check half"><input type="checkbox" checked={x.required} onChange={e => up(i, { required: e.target.checked })} /><span>{x.type == 'yes' ? 'Has to be ticked' : 'Has to be answered'}</span></label>}
    {per && x.type != 'note' && <label className="check"><input type="checkbox" checked={x.per == 'person'} onChange={e => up(i, { per: e.target.checked ? 'person' : 'team' })} /><span>Ask each person in the team<small>Like their department or register number. Otherwise it’s asked once for the team.</small></span></label>}
    <Box label={x.type == 'note' ? 'Text' : 'Help text (optional)'} wide><input maxLength={300} value={x.hint ?? ''} onChange={e => up(i, { hint: e.target.value })} /></Box>
    {['choice', 'many'].includes(x.type) && <Box label="Choices, one per line" wide><textarea required rows={3} value={(x.options ?? []).join('\n')} onChange={e => up(i, { options: e.target.value.split('\n') })} /></Box>}</div></Fold>)}
    {!q.length && <Empty>Name and email are always asked. Add anything else you need.</Empty>}
    <div className="acts"><button type="button" className="btn line" onClick={() => { set([...q, { label: '', type: 'short', options: [], required: false, hint: '' }]); setAt(q.length) }}>Add a question</button></div></>
}
/** What the server wants: trimmed, choices only where they mean something, no empty help text. */
export const clean = (q: Row[]) => q.map(({ label, type, options, required, per, hint }) => ({ label: label.trim(), type, required: type == 'note' ? false : !!required, ...(per == 'person' ? { per } : {}), ...(hint?.trim() ? { hint: hint.trim() } : {}), ...(['choice', 'many'].includes(type) ? { options: (options ?? []).map((o: string) => o.trim()).filter(Boolean) } : {}) }))

export function FormEditor({ e }: { e: Row }) {
  const [q, setQ] = useState<Row[]>(() => e.questions.map((x: Row) => ({ hint: '', ...x, options: x.options ?? [] }))), [t, setT] = useState<Row>(() => ({ intro: e.page?.intro ?? '', done: e.page?.done ?? '' })), [dirty, setDirty] = useState(false)
  const draft = { ...e, questions: clean(q).filter(x => x.label), page: { ...e.page, ...t } }
  return <Studio e={e} draft={draft} dirty={dirty} save={async () => { if (await act('/events/' + e.id, 'PATCH', { questions: clean(q), page: { ...e.page, ...t } }, 'Form saved.')) setDirty(false) }}>
    <section><h2>Before the form</h2><div className="form"><Box label="A note above the form (optional)" wide><textarea rows={3} value={t.intro} placeholder="Eligibility, what to bring, the rules…" onChange={x => { setT({ ...t, intro: x.target.value }); setDirty(true) }} /></Box>
      <Box label="What people see once they’ve registered (optional)" wide><textarea rows={3} value={t.done} placeholder="Join the WhatsApp group: https://…" onChange={x => { setT({ ...t, done: x.target.value }); setDirty(true) }} /></Box></div>
      <p className="hint">{e.team_max == 1 ? 'People come alone.' : `Teams of ${e.team_min} to ${e.team_max}.`} Seats, team size and registration dates are under Plan, Registration.</p></section>
    <section><h2>Questions</h2><div className="form"><QuestionList q={q} set={l => { setQ(l); setDirty(true) }} per={e.team_max > 1} /></div>
      {e.seats > 0 && <p className="hint">People have already registered. Answers are kept under the question’s wording, so changing the wording starts a new column.</p>}</section>
  </Studio>
}
