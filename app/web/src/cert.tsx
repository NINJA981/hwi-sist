import { useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { Cel, Num, OneLine, PARTS, Qr, layoutOf, measure, paper, qrMin, settle, spotOf, type Arranging, type Extra, type Layout, type Spot } from './arrange'
import { Busy, Form, Load, Panel, Sure, act, date, toast, useApi, type Row } from './ui'

/** The four kinds of certificate, each with its own wording. */
export const CERT_KINDS: [string, string, string][] = [['participant', 'Participant', ''], ['winner', 'Winner', 'first place'], ['crew', 'Crew', 'front desk'], ['guest', 'Guest', 'a speaker']]
export const kindName = (k: string) => CERT_KINDS.find(x => x[0] == k)?.[1] ?? k
const STYLES: [string, string][] = [['classic', 'Classic'], ['modern', 'Modern'], ['bold', 'Bold'], ['minimal', 'Minimal']]
const FONTS: [string, string][] = [['serif', 'Serif'], ['sans', 'Clean'], ['display', 'Loud']]
const WORDS = '{event} {dates} {place} {note} {club}'

/** The days an event ran, as a certificate would say them. */
export function certDates(e: Row) {
  const days: string[] = (e.days ?? []).map((d: Row) => d.starts_at).filter(Boolean).sort()
  if (days.length > 1) return days.length == 2 ? `${date(days[0])} and ${date(days[1])}` : `${date(days[0])} to ${date(days[days.length - 1])}`
  if (!e.starts_at) return ''
  return e.ends_at && date(e.ends_at) != date(e.starts_at) ? `${date(e.starts_at)} to ${date(e.ends_at)}` : date(e.starts_at)
}
/** Puts the real words in for {event} and the rest, and tidies what an empty one leaves behind. */
export const fill = (t: string, x: Row, d: Row) => (t || '')
  .replace(/\{(\w+)\}/g, (m, k) => ({ name: x.name, event: x.title, dates: certDates(x), place: x.place, note: x.note, club: d.org } as Row)[k] ?? m)
  .replace(/,\s*,/g, ',').replace(/\s+as\s*\./g, '.').replace(/,\s*\./g, '.').replace(/\s{2,}/g, ' ').trim()

/**
 * One certificate, drawn to the size of the paper it prints on. x has name, title, dates, kind, note, code, issued_at, and site:
 * the public address its code leads to. The style arranges the page, unless things were placed by hand (d.layout).
 */
export function CertView({ d, x, edit }: { d: Row; x: Row; edit?: Arranging }) {
  const t = d.texts?.[x.kind] ?? d.texts?.participant ?? {}, link = (x.site ?? location.origin) + '/verify/' + (x.code ?? 'SAMPLE'), l = layoutOf(d)
  const small = d.footer ? fill(d.footer, x, d) : x.issued_at ? 'Issued ' + date(x.issued_at) : ''
  const el: Record<string, ReactNode> = {
    logo: d.logo && <img data-k="logo" className="clogo" src={d.logo} alt="" />,
    org: d.org && <p data-k="org" className="corg">{d.org}</p>,
    heading: t.heading && <p data-k="heading" className="chead">{fill(t.heading, x, d)}</p>,
    intro: d.intro && <p data-k="intro" className="cintro">{fill(d.intro, x, d)}</p>,
    name: <h1 data-k="name" className="cname">{l ? <OneLine z={[d.style, d.font, d.size, l.at.name?.z].join()}>{x.name}</OneLine> : x.name}</h1>,
    body: t.body && <p data-k="body" className="cbody">{fill(t.body, x, d)}</p>,
    ...Object.fromEntries((d.signs ?? []).map((s: Row, i: number) => ['sign' + i, (s.name || s.image) && <div key={i} data-k={'sign' + i} className="csign">{s.image ? <img src={s.image} alt="" /> : <i />}<b>{s.name}</b><span>{s.title}</span></div>])),
    footer: (small || !l) && <span data-k="footer" className="csmall">{small}</span>,
    link: <span data-k="link" className="csmall">Check it at {link.replace(/^https?:\/\//, '')}</span>,
    qr: d.qr && <Qr data-k="qr" text={link} />,
  }
  const signs = [el.sign0, el.sign1, el.sign2].filter(Boolean)
  return <article className={`certpage cs-${d.style || 'classic'} cf-${d.font || 'serif'} ${d.size == 'portrait' ? 'tall' : 'wide'}${edit && l ? ' arranging' : ''}`} style={{ '--paper': d.paper || '#fff', '--ink': d.ink || '#111', '--acc': d.accent || '#fac800', backgroundImage: d.background ? `url("${d.background}")` : undefined } as any}>
    {l ? <>
      {l.extra.map((s, i) => <Cel key={'x' + i} k={'x' + i} s={s} d={d} edit={edit} label={s.image ? 'Picture' : 'Text'}>{s.image ? <img className="cpic" src={s.image} alt="" /> : <p className="ctext">{fill(s.text, x, d) || (edit ? 'Empty text' : '')}</p>}</Cel>)}
      {Object.keys(PARTS).filter(k => el[k] && !l.at[k]?.hide).map(k => <Cel key={k} k={k} s={spotOf(l, k)} d={d} edit={edit} label={PARTS[k][0]}>{el[k]}</Cel>)}
    </> : <div className="cin">
      <header>{el.logo}{el.org}</header>
      <div className="cmid">{el.heading}{el.intro}{el.name}{el.body}</div>
      {signs.length > 0 && <div className="csigns">{signs}</div>}
      <footer>{el.footer}{el.qr}{el.link}</footer>
    </div>}
  </article>
}

/** A page of certificates for printing: sets the paper the right way round. */
export const PaperSize = ({ d }: { d: Row }) => <style>{`@page{size:A4 ${d.size == 'portrait' ? 'portrait' : 'landscape'};margin:0}`}</style>

/** Shrinks a picture to a sensible size and stores it here; returns its address. */
async function upload(f: File, max: number) {
  if (!/^image\/(png|jpeg|webp)$/.test(f.type)) { toast('Use a PNG or JPEG picture.', true); return '' }
  const b = await createImageBitmap(f), k = Math.min(1, max / Math.max(b.width, b.height)), cv = document.createElement('canvas')
  cv.width = Math.round(b.width * k); cv.height = Math.round(b.height * k); cv.getContext('2d')!.drawImage(b, 0, 0, cv.width, cv.height)
  let data = '', q = .9
  do { data = (f.type == 'image/png' ? cv.toDataURL('image/png') : cv.toDataURL('image/jpeg', q)).split(',')[1]; q -= .15 } while (data.length > 1_400_000 && q > .3 && f.type != 'image/png')
  if (data.length > 1_400_000) { toast('That picture is too big. Use a smaller one.', true); return '' }
  const r: any = await act('/images', 'POST', { data }); return r?.url ?? ''
}
function Upload({ label, max, done, small }: { label: string; max: number; done: (url: string) => void; small?: boolean }) {
  const [busy, setBusy] = useState(false)
  return <label className={'btn line' + (small ? ' small' : '')}>{busy ? 'Uploading…' : label}<input type="file" accept="image/png,image/jpeg,image/webp" hidden disabled={busy} onChange={async e => { const f = e.target.files?.[0]; e.target.value = ''; if (!f) return; setBusy(true); try { const u = await upload(f, max); if (u) done(u) } finally { setBusy(false) } }} /></label>
}
function Picture({ label, value, set, max, hint }: { label: string; value: string; set: (v: string) => void; max: number; hint?: string }) {
  return <div className="field picture"><span className="lbl">{label}</span><div className="pic">{value ? <img src={value} alt="" /> : <i />}<Upload small label={value ? 'Change' : 'Upload'} max={max} done={set} />{value && <button type="button" className="link" onClick={() => set('')}>Remove</button>}</div>{hint && <small className="hint">{hint}</small>}</div>
}
const Box = ({ label, children, wide, hint }: { label: string; children: ReactNode; wide?: boolean; hint?: string }) => <div className={'field' + (wide ? '' : ' half')}><label>{label}{children}</label>{hint && <small className="hint">{hint}</small>}</div>
const Chips = ({ legend, opts, v, set }: { legend: string; opts: [string, string][]; v: string; set: (v: string) => void }) => <fieldset><legend>{legend}</legend><div className="chips">{opts.map(([k, n]) => <button type="button" key={k} aria-pressed={v == k} onClick={() => set(k)}>{n}</button>)}</div></fieldset>

/** Only what an event changed from the club's design, so later club changes still reach it. */
const diff = (d: Row, base: Row) => {
  const o: Row = {}
  for (const k of Object.keys(d)) if (k != 'texts' && JSON.stringify(d[k]) != JSON.stringify(base[k])) o[k] = d[k]
  const t = Object.fromEntries(Object.entries(d.texts ?? {}).filter(([k, v]) => JSON.stringify(v) != JSON.stringify(base.texts?.[k])))
  if (Object.keys(t).length) o.texts = t
  return o
}

/**
 * The certificate designer. For the club, value is the whole design. For an event, base is the club's
 * design and value only what the event changes; saving keeps it that way.
 */
export function CertEditor({ value, base: club, sample, save, note }: { value: Row; base?: Row; sample: Row; save: (d: Row) => Promise<any>; note?: ReactNode }) {
  const base = club && { layout: {}, ...club } as Row, start = (): Row => base ? { ...base, ...value, texts: { ...base.texts, ...value.texts } } : { layout: {}, ...value }
  const [d, set] = useState<Row>(start), [dirty, setDirty] = useState(false), [kind, setKind] = useState('participant'), [busy, setBusy] = useState(false)
  const up = (b: Row) => { set({ ...d, ...b }); setDirty(true) }, t: Row = d.texts?.[kind] ?? {}, upT = (b: Row) => up({ texts: { ...d.texts, [kind]: { heading: '', body: '', ...t, ...b } } })
  const signs: Row[] = d.signs ?? [], upS = (i: number, b: Row) => up({ signs: signs.map((s, j) => j == i ? { ...s, ...b } : s) })
  const own = base && Object.keys(diff(d, base)).length > 0
  const [sel, pick] = useState('name'), [long, setLong] = useState(false), [again, setAgain] = useState(false), look = useRef<HTMLDivElement>(null), kept = useRef<Record<string, Layout>>({}), [today] = useState(() => new Date().toISOString())
  const side = d.size == 'portrait' ? 'portrait' : 'landscape', lay = layoutOf(d), arrange = (l?: Layout) => up({ layout: { ...Object.fromEntries(Object.entries(d.layout ?? {}).filter(([k]) => k != side)), ...(l ? { [side]: l } : {}) } })
  const fromStyle = () => arrange(measure(look.current!.querySelector<HTMLElement>('.certpage')!, d))
  // starting again: the style's own arrangement has to be on screen before it can be read
  useLayoutEffect(() => { if (again && !lay) { setAgain(false); fromStyle() } }, [again, lay])
  // a removed signature takes its place with it, and the ones after it keep theirs
  const dropSign = (i: number) => up({ signs: signs.filter((_, j) => j != i), layout: Object.fromEntries(Object.entries((d.layout ?? {}) as Record<string, Layout>).map(([k, l]) => { const at = { ...l.at }; for (let j = i; j < 3; j++) { delete at['sign' + j]; if (l.at['sign' + (j + 1)]) at['sign' + j] = l.at['sign' + (j + 1)] } return [k, { ...l, at }] })) })
  const x: Row = { issued_at: today, ...sample, ...(long ? { name: 'Venkata Satyanarayana Lakshmi Narasimhan Raghunathan' } : {}), kind, note: CERT_KINDS.find(k => k[0] == kind)?.[2] ?? '' }
  return <div className="studio cstudio"><div className="edit">
    {note}
    <section><h2>Look</h2><div className="form">
      <Chips legend="Style" opts={STYLES} v={d.style} set={v => up({ style: v })} />
      <Chips legend="Paper" opts={[['landscape', 'A4 wide'], ['portrait', 'A4 tall']]} v={d.size} set={v => up({ size: v })} />
      <Chips legend="Lettering" opts={FONTS} v={d.font} set={v => up({ font: v })} />
      <fieldset className="colours"><legend>Colours</legend><div className="chips">{([['paper', 'Paper'], ['ink', 'Writing'], ['accent', 'Accent']] as const).map(([k, n]) => <label key={k} className="colour"><input type="color" value={d[k] || '#ffffff'} onChange={e => up({ [k]: e.target.value })} />{n}</label>)}</div></fieldset>
      <Picture label="Logo" value={d.logo} set={v => up({ logo: v })} max={800} hint="A PNG with a see-through background looks best." />
      <Picture label="Background picture" value={d.background} set={v => up({ background: v })} max={2400} hint="Optional. It fills the whole page, so keep it light." />
      <Box label="Club name on it"><input maxLength={80} value={d.org ?? ''} onChange={e => up({ org: e.target.value })} /></Box>
      <Box label="Line above the name"><input maxLength={80} placeholder="This is presented to" value={d.intro ?? ''} onChange={e => up({ intro: e.target.value })} /></Box>
    </div></section>
    <section><h2>Where things go</h2><div className="form"><Chips legend="Arrangement" opts={[['auto', 'By the style'], ['free', 'Place it myself']]} v={lay ? 'free' : 'auto'} set={v => { if ((v == 'free') == !!lay) return; if (lay) { kept.current[side] = lay; arrange() } else if (kept.current[side]) arrange(kept.current[side]); else fromStyle() }} /></div>
      <p className="hint">{lay ? `Drag things on the preview, or pick one under it to type exact positions. This is for A4 ${side == 'portrait' ? 'tall' : 'wide'}; the other paper keeps its own arrangement.` : 'The style decides. Choose “Place it myself” to move anything, and to add your own text and pictures.'}</p></section>
    <section><h2>Words</h2><p className="hint">Each kind of certificate has its own. {WORDS} fill themselves in. The note is what you type when you issue one, like “first place”.</p>
      <div className="chips kinds">{CERT_KINDS.map(([k, n]) => <button type="button" key={k} aria-pressed={kind == k} onClick={() => setKind(k)}>{n}</button>)}</div>
      <div className="form"><Box label="Heading" wide><input maxLength={80} value={t.heading ?? ''} onChange={e => upT({ heading: e.target.value })} /></Box><Box label="Under the name" wide><textarea rows={3} maxLength={400} value={t.body ?? ''} onChange={e => upT({ body: e.target.value })} /></Box></div>
    </section>
    <section><h2>Signatures</h2><p className="hint">Up to three. Upload a signed name on white paper, photographed or scanned, or leave the picture out for a line to sign on.</p>
      {signs.map((s, i) => <div className="form sign" key={i}><Box label="Name"><input maxLength={80} value={s.name} onChange={e => upS(i, { name: e.target.value })} /></Box><Box label="Title"><input maxLength={80} placeholder="President" value={s.title} onChange={e => upS(i, { title: e.target.value })} /></Box><Picture label="Signature" value={s.image} set={v => upS(i, { image: v })} max={700} /><button type="button" className="link" onClick={() => dropSign(i)}>Remove this signature</button></div>)}
      {signs.length < 3 && <button type="button" className="btn line" onClick={() => up({ signs: [...signs, { name: '', title: '', image: '' }] })}>Add a signature</button>}
    </section>
    <section><h2>Bottom line</h2><div className="form"><Box label="Small print" wide hint="Leave empty to show the date it was issued."><input maxLength={200} value={d.footer ?? ''} onChange={e => up({ footer: e.target.value })} /></Box>
      <label className="check"><input type="checkbox" checked={!!d.qr} onChange={e => up({ qr: e.target.checked })} /><span>Show a QR code that proves it’s real<small>It opens this site’s page for that certificate. It’s always black on white, so phones can read it on any design.</small></span></label></div></section>
    <div className="savebar"><button className="btn" disabled={!dirty || busy} onClick={async () => { setBusy(true); try { if (await save(base ? diff(d, base) : d)) setDirty(false) } finally { setBusy(false) } }}>{busy ? 'Saving…' : dirty ? 'Save design' : 'Saved'}</button>
      {base && own && <button type="button" className="btn line" onClick={() => { set(base); setDirty(true) }}>Use the club design</button>}
      {dirty && <span className="hint">Not saved yet.</span>}</div>
  </div>
    <div className="look" aria-label="Preview" ref={look}><p className="hint">Preview of a {kindName(kind).toLowerCase()} certificate{base ? own ? ', changed for this event' : ', the club design' : ''}. Certificates already issued change too.</p><CertView d={d} x={x} edit={lay && { sel, pick, move: (k, b) => arrange(change(lay, k, b, d)) }} />
      <button type="button" className="link" style={{ marginLeft: 0 }} aria-pressed={long} onClick={() => setLong(!long)}>{long ? 'Back to a short name' : 'Try a very long name'}</button>
      {lay && <Placing d={d} l={lay} set={arrange} sel={sel} pick={pick} has={{ logo: d.logo, org: d.org, heading: t.heading, intro: d.intro, name: true, body: t.body, ...Object.fromEntries(signs.map((s, i) => ['sign' + i, s.name || s.image])), footer: true, link: true, qr: d.qr }} again={() => { arrange(); setAgain(true); pick('name') }} />}</div></div>
}

/** The arrangement with one thing changed. Things added by hand are x0, x1 and so on. */
const change = (l: Layout, k: string, b: Partial<Extra>, d: Row): Layout => { const s = settle(k, { ...spotOf(l, k), ...b }, d); return k in PARTS ? { ...l, at: { ...l.at, [k]: s } } : { ...l, extra: l.extra.map((e, i) => 'x' + i == k ? s as Extra : e) } }

/** Under the preview: everything on the certificate, and exact numbers for the one picked. Positions are in millimetres of real paper. */
function Placing({ d, l, set, sel, pick, has, again }: { d: Row; l: Layout; set: (l: Layout) => void; sel: string; pick: (k: string) => void; has: Row; again: () => void }) {
  const [pw, ph] = paper(d), names: [string, string][] = [...Object.keys(PARTS).filter(k => has[k]).map(k => [k, PARTS[k][0]] as [string, string]), ...l.extra.map((e, i) => ['x' + i, e.image ? 'Picture' : e.text.slice(0, 18) || 'Text'] as [string, string])]
  const k = names.some(n => n[0] == sel) ? sel : 'name', s = settle(k, spotOf(l, k), d), own = k in PARTS ? undefined : l.extra[+k.slice(1)], up = (b: Partial<Extra>) => set(change(l, k, b, d)), pic = k == 'qr' || k == 'logo' || !!own?.image
  const add = (e: Partial<Extra>) => { set({ ...l, extra: [...l.extra, { x: 35, y: 45, w: 30, text: '', image: '', ...e }] }); pick('x' + l.extra.length) }
  return <div className="place">
    <div className="chips" role="group" aria-label="What to place">{names.map(([n, t]) => <button type="button" key={n} aria-pressed={n == k} onClick={() => pick(n)}>{t}{spotOf(l, n).hide ? ' (hidden)' : ''}</button>)}</div>
    <div className="nums" key={k}><Num label="From left" unit="mm" v={s.x * pw / 100} min={0} max={(100 - s.w) * pw / 100} set={v => up({ x: v / pw * 100 })} /><Num label="From top" unit="mm" v={s.y * ph / 100} min={0} max={.98 * ph} set={v => up({ y: v / ph * 100 })} /><Num label="Width" unit="mm" v={s.w * pw / 100} min={(k == 'qr' ? qrMin(d) : 2) * pw / 100} max={(k == 'qr' ? 40 : 100) * pw / 100} set={v => up({ w: v / pw * 100 })} />{!pic && <Num label="Size" unit="%" v={(s.z ?? 1) * 100} min={30} max={400} set={v => up({ z: Math.round(v) / 100 })} />}</div>
    {own && (own.image ? <Picture label="Picture" value={own.image} set={v => v ? up({ image: v }) : up({ image: '', text: 'Your text' })} max={1200} /> : <Box label="Text" wide hint={`${WORDS} {name} work here too.`}><textarea rows={2} maxLength={300} value={own.text} onChange={e => up({ text: e.target.value })} /></Box>)}
    <div className="chips">
      {!pic && ([['left', 'Left'], ['center', 'Middle'], ['right', 'Right']] as [NonNullable<Spot['align']>, string][]).map(([v, n]) => <button type="button" key={v} aria-pressed={(s.align ?? 'center') == v} onClick={() => up({ align: v })}>{n}</button>)}
      <button type="button" onClick={() => up({ x: 50 - s.w / 2 })}>Centre on page</button>
      {!pic && <label className="colour"><input type="color" value={s.color || d.ink || '#111111'} onChange={e => up({ color: e.target.value })} />Colour</label>}
      {!pic && s.color && <button type="button" onClick={() => up({ color: '' })}>Usual colour</button>}
      {own ? <button type="button" onClick={() => { set({ ...l, extra: l.extra.filter((_, i) => 'x' + i != k) }); pick('name') }}>Remove</button> : k != 'qr' && k != 'name' && <button type="button" aria-pressed={!!s.hide} onClick={() => up({ hide: !s.hide })}>{s.hide ? 'Hidden' : 'Hide'}</button>}
    </div>
    <div className="acts">{l.extra.length < 10 && <><button type="button" className="btn line" onClick={() => add({ text: 'Your text' })}>Add text</button><Upload label="Add a picture" max={1200} done={image => add({ image, w: 16, x: 42 })} /></>}<Sure className="link" ask="Lose this arrangement?" run={again}>Start again from the style</Sure></div>
  </div>
}

/** The certificates part of an event's report: design, issue, add by hand, print, email. */
export function CertSection({ e, list, every, setEvery }: { e: Row; list: Row[]; every: boolean; setEvery: (v: boolean) => void }) {
  const [design, setDesign] = useState(false), [one, setOne] = useState(false), [many, setMany] = useState(false), open = ['live', 'done'].includes(e.status), unsent = list.filter(x => x.email && !x.mailed_at && !x.revoked).length
  const issued = (x: any, what: string) => { if (x) toast(x.issued ? `Issued ${x.issued} ${what}.` : 'Everyone already has one.') }
  return <section className="certs"><h2>Certificates</h2>
    <div className="acts col">
      <button className="btn line" onClick={() => setDesign(true)}>Design for this event</button>
      {e.days.length > 1 && <label className="check"><input type="checkbox" checked={every} onChange={x => setEvery(x.target.checked)} /><span>Only people who came every day</span></label>}
      <Busy disabled={e.status != 'done'} run={async () => issued(await act(`/events/${e.id}/certificates`, 'POST', { every }), 'participant certificates')}>Issue to everyone who came</Busy>
      <Busy disabled={!open} run={async () => issued(await act(`/events/${e.id}/certificates/crew`, 'POST'), 'crew certificates')}>Issue to the crew</Busy>
      <button className="btn line" disabled={!open} onClick={() => setOne(true)}>Add one by hand</button>
      <button className="btn line" disabled={!open} onClick={() => setMany(true)}>Paste a list</button>
      {e.status != 'done' && <p className="hint">Participant certificates go out once the event is finished. Winners, crew and guests can get theirs from the start.</p>}
      {list.length > 0 && <a className="btn line" href={`/app/events/${e.id}/certificates`} target="_blank">Print them all</a>}
      {unsent > 0 && <Busy run={async () => { const x: any = await act(`/events/${e.id}/certificates/mail`, 'POST'); if (x) toast(`${x.mailed} put in the outbox.`) }}>{`Email ${unsent} of them`}</Busy>}
    </div>
    <ul className="plain">{list.map(x => <li key={x.code}><a href={'/verify/' + x.code} target="_blank">{x.name}</a> <span className="hint">{kindName(x.kind)}{x.note && x.kind != 'participant' ? ', ' + x.note : ''}{x.revoked ? ', withdrawn' : x.mailed_at ? ', emailed' : ''}</span></li>)}</ul>
    {design && <Panel wide title="Certificate design" close={() => setDesign(false)}><EventDesign e={e} /></Panel>}
    {many && <Panel title="Certificates from a list" close={() => setMany(false)}><PasteList e={e} done={() => setMany(false)} /></Panel>}
    {one && <Panel title="Add a certificate" close={() => setOne(false)}><Form go="Issue it" init={{ kind: 'winner', name: '', email: '', note: '' }} fields={[{ k: 'kind', label: 'Kind', type: 'select', opts: CERT_KINDS.map(([k, n]) => [k, n]) }, { k: 'name', label: 'Name on it', req: true }, { k: 'note', label: 'Note', hint: 'Goes where {note} is in the wording: “first place”, “a speaker”, “front desk”.' }, { k: 'email', label: 'Email', type: 'email', hint: 'Optional. To send it to them.' }]} save={async v => { if (await act(`/events/${e.id}/certificates/one`, 'POST', v, 'Issued.')) setOne(false) }} /></Panel>}
  </section>
}
/** One person a line: name, then what they won, then an email, copied from a sheet or typed with commas. The email can be anywhere. */
export const readList = (t: string) => t.split(/\r?\n/).filter(l => l.trim()).map(l => { const c = l.split(l.includes('\t') ? '\t' : ',').map(s => s.trim()), i = c.findIndex(s => /^\S+@\S+\.\S+$/.test(s)), rest = c.filter((s, j) => s && j != i); return { name: rest[0] ?? '', note: rest.slice(1).join(', '), email: i < 0 ? '' : c[i].toLowerCase() } })
function PasteList({ e, done }: { e: Row; done: () => void }) {
  const [kind, setKind] = useState('winner'), [text, setText] = useState(''), l = readList(text), bad = l.filter(p => !p.name).length, over = l.length > 200
  return <div className="form"><Chips legend="Kind" opts={CERT_KINDS.map(([k, n]) => [k, n])} v={kind} set={setKind} />
    <Box label="One person a line" wide hint="Name, what for, email. Copy the rows from a spreadsheet, or type them with commas. Only the name is needed."><textarea rows={7} value={text} placeholder={'Asha R, first place, asha@example.com\nVikram S, second place'} onChange={x => setText(x.target.value)} /></Box>
    {l.length > 0 && <div className="scroll"><table><thead><tr><th>Name on it</th><th>For</th><th>Email</th></tr></thead><tbody>{l.slice(0, 200).map((p, i) => <tr key={i}><td>{p.name || <span className="late">No name</span>}</td><td>{p.note}</td><td>{p.email}</td></tr>)}</tbody></table></div>}
    {over && <p className="late">That’s {l.length} people. Paste up to 200 at a time.</p>}
    <div className="acts"><Busy disabled={!l.length || !!bad || over} run={async () => { const r: any = await act(`/events/${e.id}/certificates/many`, 'POST', { kind, people: l }); if (r) { toast(`Issued ${r.issued}.${r.skipped ? ` ${r.skipped} already had one.` : ''}`); done() } }}>{l.length ? `Issue ${l.length}` : 'Issue them'}</Busy><span className="hint">Nothing is emailed until you press Email.</span></div></div>
}
function EventDesign({ e }: { e: Row }) {
  const q = useApi<Row>('/certificate-design')
  return <Load q={q}>{(base: Row) => <CertEditor base={base} value={e.cert ?? {}} sample={{ name: 'Sample Name', title: e.title, starts_at: e.starts_at, ends_at: e.ends_at, days: e.days, place: e.place, code: 'SAMPLE' }} save={d => act(`/events/${e.id}/cert`, 'PUT', { design: d }, 'Design saved.')} note={<p className="hint">Anything you leave as it is follows the club’s design. Change the club’s in Club, Certificates.</p>} />}</Load>
}
/** Every certificate of an event, one per page, ready to print or save as one PDF. */
export function PrintAll({ e }: { e: Row }) {
  const q = useApi<Row>(`/events/${e.id}/certificates`)
  return <Load q={q}>{(r: Row) => <div className="printall"><PaperSize d={r.design} /><div className="acts noprint"><button className="btn" onClick={() => print()}>Print or save as PDF</button><span className="hint">{r.list.length} certificates, one a page. In the print window, turn off headers and footers and turn on background graphics.</span>{/^http:\/\/(localhost|127\.)/.test(r.event.site) && <p className="late">These QR codes lead to this computer only. Print from the live site, or set SITE_URL first.</p>}</div>{r.list.map((x: Row) => <CertView key={x.code} d={r.design} x={{ ...r.event, ...x }} />)}</div>}</Load>
}
