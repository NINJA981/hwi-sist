import { useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react'
import QRCode from 'qrcode'
import type { Row } from './ui'

/** Where one thing sits. x, y and w are percentages of the paper; z is its size next to normal. */
export type Spot = { x: number; y: number; w: number; z?: number; align?: 'left' | 'center' | 'right'; color?: string; hide?: boolean }
export type Extra = Spot & { text: string; image: string }
export type Layout = { at: Record<string, Spot>; extra: Extra[] }
export type Arranging = { sel: string; pick: (k: string) => void; move: (k: string, s: Partial<Spot>) => void }

/** Every part of a certificate, back to front, and where it goes if it was never placed (a logo added later, say). */
export const PARTS: Record<string, [string, Spot]> = {
  logo: ['Logo', { x: 42, y: 7, w: 16 }], org: ['Club name', { x: 10, y: 17, w: 80 }], heading: ['Heading', { x: 10, y: 28, w: 80 }], intro: ['Line above the name', { x: 10, y: 36, w: 80 }],
  name: ['Name', { x: 10, y: 43, w: 80 }], body: ['Under the name', { x: 18, y: 58, w: 64 }], sign0: ['Signature 1', { x: 10, y: 74, w: 20 }], sign1: ['Signature 2', { x: 40, y: 74, w: 20 }], sign2: ['Signature 3', { x: 70, y: 74, w: 20 }],
  footer: ['Small print', { x: 6, y: 92, w: 30, align: 'left' }], link: ['Web address', { x: 60, y: 92, w: 34, align: 'right' }], qr: ['QR code', { x: 45.5, y: 80, w: 9 }],
}
export const paper = (d: Row): [number, number] => d.size == 'portrait' ? [210, 297] : [297, 210]
/** A printed code smaller than this (about 23 mm) stops scanning on ordinary phones. */
export const qrMin = (d: Row) => d.size == 'portrait' ? 11 : 8
const round = (n: number) => Math.round(n * 1000) / 1000
const between = (n: number, a: number, b: number) => round(Math.max(a, Math.min(b, n)))
/** Keeps a thing on the page. The QR code is kept on it whole, because half a code can't be read. */
export function settle(k: string, s: Spot, d: Row): Spot {
  const [pw, ph] = paper(d), w = between(s.w, k == 'qr' ? qrMin(d) : 2, k == 'qr' ? 40 : 100)
  return { ...s, w, x: between(s.x, 0, 100 - w), y: between(s.y, 0, k == 'qr' ? 100 - w * pw / ph : 98) }
}
export const layoutOf = (d: Row): Layout | undefined => d.layout?.[d.size == 'portrait' ? 'portrait' : 'landscape']
export const spotOf = (l: Layout, k: string): Spot => /^x\d/.test(k) ? l.extra[+k.slice(1)] : l.at[k] ?? PARTS[k][1]

/** Reads where the style put everything, so placing by hand starts from exactly what was on screen. */
export function measure(page: HTMLElement, d: Row): Layout {
  const p = page.getBoundingClientRect(), at: Layout['at'] = {}, left = d.style == 'modern'
  for (const e of page.querySelectorAll<HTMLElement>('[data-k]')) {
    const k = e.dataset.k!, r = e.getBoundingClientRect(), x = (r.left - p.left) / p.width * 100, y = (r.top - p.top) / p.height * 100, own = r.width / p.width * 100
    // text gets room to grow, because the next name or event may be longer than this one
    const w = ['org', 'heading', 'intro', 'name'].includes(k) ? 80 : k == 'body' ? d.size == 'portrait' ? 76 : 64 : own
    const align = k == 'footer' ? 'left' : k == 'link' ? 'right' : left && k != 'qr' ? 'left' : 'center'
    at[k] = settle(k, { x: align == 'center' ? x + own / 2 - w / 2 : x, y, w, align }, d)
  }
  return { at, extra: [] }
}

/** The code as shapes, not a picture: sharp at any print size, and there from the first moment. Black on white with its own quiet edge. */
export function Qr({ text, ...p }: { text: string; 'data-k'?: string }) {
  const [n, path] = useMemo(() => { const { size, data } = QRCode.create(text, { errorCorrectionLevel: 'M' }).modules; let s = ''; for (let i = 0; i < data.length; i++) if (data[i]) s += `M${i % size + 4} ${Math.floor(i / size) + 4}h1v1h-1z`; return [size + 8, s] }, [text])
  return <svg {...p} className="cqr" viewBox={`0 0 ${n} ${n}`} role="img" aria-label="QR code that checks this certificate"><path fill="#fff" d={`M0 0h${n}v${n}H0z`} /><path fill="#000" shapeRendering="crispEdges" d={path} /></svg>
}

/** A name on one line, made smaller when it's too long for its space, so it never runs into what's below it. */
export function OneLine({ children, z }: { children: string; z: string }) {
  const r = useRef<HTMLSpanElement>(null), [k, set] = useState(1)
  useLayoutEffect(() => {
    let on = true
    const fit = () => { const e = r.current; if (!on || !e) return; const old = e.style.fontSize; e.style.fontSize = '1em'; const a = e.offsetWidth, b = e.parentElement!.clientWidth; e.style.fontSize = old; if (a && b) set(Math.min(1, Math.floor(b / a * 990) / 1000 || 1)) }
    fit(); document.fonts?.ready.then(fit)
    const o = new ResizeObserver(fit); o.observe(r.current!.parentElement!); return () => { on = false; o.disconnect() }
  }, [children, z])
  return <span ref={r} style={{ fontSize: k + 'em' }}>{children}</span>
}

/** One thing placed by hand. While arranging, it can be dragged, widened by its handle, or moved with the arrow keys. */
export function Cel({ k, s: raw, d, label, edit, children }: { k: string; s: Spot; d: Row; label: string; edit?: Arranging; children: ReactNode }) {
  const s = settle(k, raw, d), from = useRef<{ px: number; py: number; s: Spot; page: DOMRect; h: number; wide: boolean } | null>(null), [guide, setGuide] = useState(''), me = useRef<HTMLDivElement>(null)
  const align = s.align ?? 'center', style = { left: s.x + '%', top: s.y + '%', width: s.w + '%', textAlign: align, '--z': s.z ?? 1, ...(s.color ? { color: s.color, '--ink': s.color } : {}) } as CSSProperties
  if (!edit) return <div className="cel" data-a={align} style={style}>{children}</div>
  const down = (wide: boolean) => (e: PointerEvent<HTMLElement>) => {
    if (e.button) return
    e.stopPropagation(); edit.pick(k); me.current!.setPointerCapture(e.pointerId)
    const page = me.current!.closest('.certpage')!.getBoundingClientRect()
    from.current = { px: e.clientX, py: e.clientY, s, page, h: me.current!.offsetHeight / page.height * 100, wide }
  }
  const moved = (e: PointerEvent) => {
    const f = from.current; if (!f) return
    const dx = (e.clientX - f.px) / f.page.width * 100, dy = (e.clientY - f.py) / f.page.height * 100
    if (Math.abs(e.clientX - f.px) + Math.abs(e.clientY - f.py) < 3) return
    if (f.wide) return edit.move(k, { w: Math.min(f.s.w + dx, 100 - f.s.x) })
    let x = f.s.x + dx, y = Math.min(f.s.y + dy, 100 - f.h), g = ''
    if (Math.abs(x + f.s.w / 2 - 50) < .8) { x = 50 - f.s.w / 2; g += 'v' }
    if (Math.abs(y + f.h / 2 - 50) < .8) { y = 50 - f.h / 2; g += 'h' }
    setGuide(g); edit.move(k, { x, y })
  }
  const up = () => { from.current = null; setGuide('') }
  const key = (e: KeyboardEvent) => {
    const n = e.shiftKey ? 5 : .5, by = ({ ArrowLeft: [-n, 0], ArrowRight: [n, 0], ArrowUp: [0, -n], ArrowDown: [0, n] } as Record<string, number[]>)[e.key]
    if (by) { e.preventDefault(); edit.pick(k); edit.move(k, { x: s.x + by[0], y: s.y + by[1] }) } else if (e.key == 'Enter' || e.key == ' ') { e.preventDefault(); edit.pick(k) }
  }
  return <><div ref={me} className={'cel' + (edit.sel == k ? ' on' : '')} data-a={align} style={style} tabIndex={0} role="button" aria-pressed={edit.sel == k} aria-label={`${label}. Drag it, or use the arrow keys.`} onPointerDown={down(false)} onPointerMove={moved} onPointerUp={up} onPointerCancel={up} onKeyDown={key}>{children}{edit.sel == k && <span className="grip" aria-hidden="true" onPointerDown={down(true)} />}</div>
    {[...guide].map(g => <i key={g} className={'guide ' + g} />)}</>
}

/** A number that can be half typed without jumping around; it only counts once it's in range. */
export function Num({ label, v, set, min, max, unit }: { label: string; v: number; set: (n: number) => void; min: number; max: number; unit: string }) {
  const [text, setText] = useState<string | null>(null), shown = String(Math.round(v * 10) / 10)
  return <div className="field"><label>{label} <small>{unit}</small><input type="number" inputMode="decimal" step="any" min={Math.ceil(min)} max={Math.floor(max)} value={text ?? shown} onFocus={() => setText(shown)} onBlur={() => setText(null)} onChange={e => { setText(e.target.value); const n = parseFloat(e.target.value); if (n >= min && n <= max) set(n) }} /></label></div>
}
