import { useEffect, useState, type ReactNode } from 'react'
import QRCode from 'qrcode'
import { Busy, Form, Load, Panel, act, date, toast, useApi, type Row } from './ui'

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

/** One certificate, drawn to the size of the paper it prints on. x has name, title, dates, kind, note, code, issued_at. */
export function CertView({ d, x }: { d: Row; x: Row }) {
  const [qr, setQr] = useState(''), t = d.texts?.[x.kind] ?? d.texts?.participant ?? {}, link = location.host + '/verify/' + (x.code ?? 'SAMPLE')
  useEffect(() => { if (!d.qr) return; QRCode.toDataURL(location.origin + '/verify/' + (x.code ?? 'SAMPLE'), { margin: 0, width: 300, errorCorrectionLevel: 'M', color: { dark: d.ink || '#111111', light: '#00000000' } }).then(setQr) }, [d.qr, d.ink, x.code])
  const signs: Row[] = (d.signs ?? []).filter((s: Row) => s.name || s.image)
  return <article className={`certpage cs-${d.style || 'classic'} cf-${d.font || 'serif'} ${d.size == 'portrait' ? 'tall' : 'wide'}`} style={{ '--paper': d.paper || '#fff', '--ink': d.ink || '#111', '--acc': d.accent || '#fac800', backgroundImage: d.background ? `url("${d.background}")` : undefined } as any}>
    <div className="cin">
      <header>{d.logo && <img className="clogo" src={d.logo} alt="" />}{d.org && <p className="corg">{d.org}</p>}</header>
      <div className="cmid">
        {t.heading && <p className="chead">{fill(t.heading, x, d)}</p>}
        {d.intro && <p className="cintro">{fill(d.intro, x, d)}</p>}
        <h1 className="cname">{x.name}</h1>
        {t.body && <p className="cbody">{fill(t.body, x, d)}</p>}
      </div>
      {signs.length > 0 && <div className="csigns">{signs.map((s, i) => <div key={i}>{s.image ? <img src={s.image} alt="" /> : <i />}<b>{s.name}</b><span>{s.title}</span></div>)}</div>}
      <footer><span>{d.footer ? fill(d.footer, x, d) : x.issued_at ? 'Issued ' + date(x.issued_at) : ''}</span>{d.qr && qr && <img className="cqr" src={qr} alt="" />}<span>Check it at {link}</span></footer>
    </div>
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
function Picture({ label, value, set, max, hint }: { label: string; value: string; set: (v: string) => void; max: number; hint?: string }) {
  const [busy, setBusy] = useState(false)
  return <div className="field picture"><span className="lbl">{label}</span><div className="pic">{value ? <img src={value} alt="" /> : <i />}<label className="btn line small">{busy ? 'Uploading…' : value ? 'Change' : 'Upload'}<input type="file" accept="image/png,image/jpeg,image/webp" hidden disabled={busy} onChange={async e => { const f = e.target.files?.[0]; e.target.value = ''; if (!f) return; setBusy(true); try { const u = await upload(f, max); if (u) set(u) } finally { setBusy(false) } }} /></label>{value && <button type="button" className="link" onClick={() => set('')}>Remove</button>}</div>{hint && <small className="hint">{hint}</small>}</div>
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
export function CertEditor({ value, base, sample, save, note }: { value: Row; base?: Row; sample: Row; save: (d: Row) => Promise<any>; note?: ReactNode }) {
  const start = () => base ? { ...base, ...value, texts: { ...base.texts, ...value.texts } } : value
  const [d, set] = useState<Row>(start), [dirty, setDirty] = useState(false), [kind, setKind] = useState('participant'), [busy, setBusy] = useState(false)
  const up = (b: Row) => { set({ ...d, ...b }); setDirty(true) }, t: Row = d.texts?.[kind] ?? {}, upT = (b: Row) => up({ texts: { ...d.texts, [kind]: { heading: '', body: '', ...t, ...b } } })
  const signs: Row[] = d.signs ?? [], upS = (i: number, b: Row) => up({ signs: signs.map((s, j) => j == i ? { ...s, ...b } : s) })
  const own = base && Object.keys(diff(d, base)).length > 0
  const x = { ...sample, kind, note: CERT_KINDS.find(k => k[0] == kind)?.[2] ?? '' }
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
    <section><h2>Words</h2><p className="hint">Each kind of certificate has its own. {WORDS} fill themselves in. The note is what you type when you issue one, like “first place”.</p>
      <div className="chips kinds">{CERT_KINDS.map(([k, n]) => <button type="button" key={k} aria-pressed={kind == k} onClick={() => setKind(k)}>{n}</button>)}</div>
      <div className="form"><Box label="Heading" wide><input maxLength={80} value={t.heading ?? ''} onChange={e => upT({ heading: e.target.value })} /></Box><Box label="Under the name" wide><textarea rows={3} maxLength={400} value={t.body ?? ''} onChange={e => upT({ body: e.target.value })} /></Box></div>
    </section>
    <section><h2>Signatures</h2><p className="hint">Up to three. Upload a signed name on white paper, photographed or scanned, or leave the picture out for a line to sign on.</p>
      {signs.map((s, i) => <div className="form sign" key={i}><Box label="Name"><input maxLength={80} value={s.name} onChange={e => upS(i, { name: e.target.value })} /></Box><Box label="Title"><input maxLength={80} placeholder="President" value={s.title} onChange={e => upS(i, { title: e.target.value })} /></Box><Picture label="Signature" value={s.image} set={v => upS(i, { image: v })} max={700} /><button type="button" className="link" onClick={() => up({ signs: signs.filter((_, j) => j != i) })}>Remove this signature</button></div>)}
      {signs.length < 3 && <button type="button" className="btn line" onClick={() => up({ signs: [...signs, { name: '', title: '', image: '' }] })}>Add a signature</button>}
    </section>
    <section><h2>Bottom line</h2><div className="form"><Box label="Small print" wide hint="Leave empty to show the date it was issued."><input maxLength={200} value={d.footer ?? ''} onChange={e => up({ footer: e.target.value })} /></Box>
      <label className="check"><input type="checkbox" checked={!!d.qr} onChange={e => up({ qr: e.target.checked })} /><span>Show a QR code that proves it’s real</span></label></div></section>
    <div className="savebar"><button className="btn" disabled={!dirty || busy} onClick={async () => { setBusy(true); try { if (await save(base ? diff(d, base) : d)) setDirty(false) } finally { setBusy(false) } }}>{busy ? 'Saving…' : dirty ? 'Save design' : 'Saved'}</button>
      {base && own && <button type="button" className="btn line" onClick={() => { set(base); setDirty(true) }}>Use the club design</button>}
      {dirty && <span className="hint">Not saved yet.</span>}</div>
  </div>
    <div className="look" aria-label="Preview"><p className="hint">Preview of a {kindName(kind).toLowerCase()} certificate{base ? own ? ', changed for this event' : ', the club design' : ''}. Certificates already issued change too.</p><CertView d={d} x={x} /></div></div>
}

/** The certificates part of an event's report: design, issue, add by hand, print, email. */
export function CertSection({ e, list, every, setEvery }: { e: Row; list: Row[]; every: boolean; setEvery: (v: boolean) => void }) {
  const [design, setDesign] = useState(false), [one, setOne] = useState(false), open = ['live', 'done'].includes(e.status), unsent = list.filter(x => x.email && !x.mailed_at && !x.revoked).length
  const issued = (x: any, what: string) => { if (x) toast(x.issued ? `Issued ${x.issued} ${what}.` : 'Everyone already has one.') }
  return <section className="certs"><h2>Certificates</h2>
    <div className="acts col">
      <button className="btn line" onClick={() => setDesign(true)}>Design for this event</button>
      {e.days.length > 1 && <label className="check"><input type="checkbox" checked={every} onChange={x => setEvery(x.target.checked)} /><span>Only people who came every day</span></label>}
      <Busy disabled={e.status != 'done'} run={async () => issued(await act(`/events/${e.id}/certificates`, 'POST', { every }), 'participant certificates')}>Issue to everyone who came</Busy>
      <Busy disabled={!open} run={async () => issued(await act(`/events/${e.id}/certificates/crew`, 'POST'), 'crew certificates')}>Issue to the crew</Busy>
      <button className="btn line" disabled={!open} onClick={() => setOne(true)}>Add one by hand</button>
      {e.status != 'done' && <p className="hint">Participant certificates go out once the event is finished. Winners, crew and guests can get theirs from the start.</p>}
      {list.length > 0 && <a className="btn line" href={`/app/events/${e.id}/certificates`} target="_blank">Print them all</a>}
      {unsent > 0 && <Busy run={async () => { const x: any = await act(`/events/${e.id}/certificates/mail`, 'POST'); if (x) toast(`${x.mailed} put in the outbox.`) }}>{`Email ${unsent} of them`}</Busy>}
    </div>
    <ul className="plain">{list.map(x => <li key={x.code}><a href={'/verify/' + x.code} target="_blank">{x.name}</a> <span className="hint">{kindName(x.kind)}{x.note && x.kind != 'participant' ? ', ' + x.note : ''}{x.revoked ? ', withdrawn' : x.mailed_at ? ', emailed' : ''}</span></li>)}</ul>
    {design && <Panel wide title="Certificate design" close={() => setDesign(false)}><EventDesign e={e} /></Panel>}
    {one && <Panel title="Add a certificate" close={() => setOne(false)}><Form go="Issue it" init={{ kind: 'winner', name: '', email: '', note: '' }} fields={[{ k: 'kind', label: 'Kind', type: 'select', opts: CERT_KINDS.map(([k, n]) => [k, n]) }, { k: 'name', label: 'Name on it', req: true }, { k: 'note', label: 'Note', hint: 'Goes where {note} is in the wording: “first place”, “a speaker”, “front desk”.' }, { k: 'email', label: 'Email', type: 'email', hint: 'Optional. To send it to them.' }]} save={async v => { if (await act(`/events/${e.id}/certificates/one`, 'POST', v, 'Issued.')) setOne(false) }} /></Panel>}
  </section>
}
function EventDesign({ e }: { e: Row }) {
  const q = useApi<Row>('/certificate-design')
  return <Load q={q}>{(base: Row) => <CertEditor base={base} value={e.cert ?? {}} sample={{ name: 'Sample Name', title: e.title, starts_at: e.starts_at, ends_at: e.ends_at, days: e.days, place: e.place, code: 'SAMPLE' }} save={d => act(`/events/${e.id}/cert`, 'PUT', { design: d }, 'Design saved.')} note={<p className="hint">Anything you leave as it is follows the club’s design. Change the club’s in Club, Certificates.</p>} />}</Load>
}
/** Every certificate of an event, one per page, ready to print or save as one PDF. */
export function PrintAll({ e }: { e: Row }) {
  const q = useApi<Row>(`/events/${e.id}/certificates`)
  return <Load q={q}>{(r: Row) => <div className="printall"><PaperSize d={r.design} /><div className="acts noprint"><button className="btn" onClick={() => print()}>Print or save as PDF</button><span className="hint">{r.list.length} certificates, one a page. In the print window, turn off headers and footers and turn on background graphics.</span></div>{r.list.map((x: Row) => <CertView key={x.code} d={r.design} x={{ ...r.event, ...x }} />)}</div>}</Load>
}
