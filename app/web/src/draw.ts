// Draws posters and cards on a canvas in the browser. Nothing here is uploaded: the picture is downloaded, then goes to Google Drive by hand.
export const SIZES: Record<string, [string, number, number]> = { post: ['Instagram post', 1080, 1350], story: ['Story or status', 1080, 1920], square: ['Square', 1080, 1080], wide: ['LinkedIn or X', 1200, 675] }
export const TONES: Record<string, [string, string, string]> = { yellow: ['Yellow', '#fac800', '#09090b'], black: ['Black', '#09090b', '#fac800'], white: ['White', '#ffffff', '#09090b'], blue: ['Blue', '#2747f5', '#ffffff'], green: ['Green', '#007d52', '#ffffff'], pink: ['Pink', '#ff7ab8', '#09090b'] }
export const KINDS: Record<string, string> = { title: 'Announcement', count: 'Countdown', list: 'Winners or a list' }
export type Art = { size: string; tone: string; kind: string; title: string; big: string; text: string; foot: string; photo?: CanvasImageSource & { width: number; height: number } | null; shade?: number }
const LOGO = 'M0 0H10V31H16V0H26V72H16V41H10V72H0ZM35 0H45V62H51V24H61V62H67V0H77V72H35ZM86 0H96V72H86Z'
const HEAD = 'Anybody, "Arial Black", sans-serif', TEXT = '"Hanken Grotesk", Arial, sans-serif'

/** Breaks text into lines no wider than w. A single word that's too long is cut by letters rather than running off the edge. */
export function wrap(width: (s: string) => number, text: string, w: number): string[] {
  const out: string[] = []
  for (const para of text.split('\n')) {
    let line = ''
    for (let word of para.split(/\s+/)) {
      if (line && width(line + ' ' + word) <= w) { line += ' ' + word; continue }
      if (line) out.push(line)
      while (width(word) > w && word.length > 1) { let n = word.length - 1; while (n > 1 && width(word.slice(0, n)) > w) n--; out.push(word.slice(0, n)); word = word.slice(n) }
      line = word
    }
    out.push(line)
  }
  return out
}
/** The biggest size at which the text fits the box without splitting a word, down to a floor. */
function fit(x: CanvasRenderingContext2D, text: string, font: (n: number) => string, w: number, h: number, max: number, min: number, lead: number) {
  for (let n = max; ; n -= 2) {
    x.font = font(n); const width = (s: string) => x.measureText(s).width, l = wrap(width, text, w)
    if (n <= min || l.length * n * lead <= h && text.split(/\s+/).every(s => width(s) <= w)) return { n, l: l.slice(0, Math.max(1, Math.floor(h / (n * lead)))) }
  }
}
export async function paint(cv: HTMLCanvasElement, a: Art) {
  await Promise.all([document.fonts.load(`850 80px Anybody`), document.fonts.load(`600 40px "Hanken Grotesk"`), document.fonts.load(`700 40px "Hanken Grotesk"`)]).catch(() => {})
  const [, W, H] = SIZES[a.size], x = cv.getContext('2d')!, [, bg, tone] = TONES[a.tone], ink = a.photo ? '#ffffff' : tone, m = Math.round(W * .075)
  cv.width = W; cv.height = H; x.fillStyle = bg; x.fillRect(0, 0, W, H)
  if (a.photo) { const k = Math.max(W / a.photo.width, H / a.photo.height), w = a.photo.width * k, h = a.photo.height * k; x.drawImage(a.photo, (W - w) / 2, (H - h) / 2, w, h); x.fillStyle = `rgba(9,9,11,${a.shade ?? .55})`; x.fillRect(0, 0, W, H) }
  // Instagram and WhatsApp put their own buttons over the top and bottom of a story
  const top = a.size == 'story' ? 250 : m, bottom = H - (a.size == 'story' ? 300 : m), logo = Math.round(W * .085)
  x.save(); x.translate(m, top); x.scale(logo / 72, logo / 72); x.fillStyle = a.photo ? bg == '#09090b' ? '#fac800' : bg : ink; x.fill(new Path2D(LOGO)); x.restore()
  x.fillStyle = ink; x.textBaseline = 'alphabetic'; x.font = `850 ${Math.round(logo * .62)}px ${HEAD}`; x.fillText('SIST', m + logo * 1.5, top + logo)
  let end = bottom
  if (a.foot.trim()) { const f = fit(x, a.foot, n => `700 ${n}px ${TEXT}`, W - m * 2, H * .16, Math.round(W * .038), 20, 1.3); end = bottom - f.l.length * f.n * 1.3; f.l.forEach((s, i) => x.fillText(s, m, end + (i + 1) * f.n * 1.3 - f.n * .3)); end -= m * .5; x.fillRect(m, end, W - m * 2, Math.max(4, W * .005)); end -= m * .45 }
  let from = top + logo + m * .7; const box = W - m * 2
  if (a.kind == 'count' && a.big.trim()) { const f = fit(x, a.big, n => `850 ${n}px ${HEAD}`, box, (end - from) * .55, Math.round(W * .62), 60, .95); f.l.forEach((s, i) => x.fillText(s, m - f.n * .04, from + (i + 1) * f.n * .95 - f.n * .12)); from += f.l.length * f.n * .95 + m * .3 }
  const list = a.kind == 'list', room = end - from, body = a.text.trim()
  const t = fit(x, a.title || ' ', n => `850 ${n}px ${HEAD}`, box, room * (body ? list ? .4 : .62 : 1), Math.round(W * (list ? .1 : .15)), 34, 1.02), th = t.l.length * t.n * 1.02
  const b = body ? fit(x, body, n => `600 ${n}px ${TEXT}`, box, room - th - m * .5, Math.round(W * (list || a.kind == 'count' ? .056 : .042)), 20, 1.36) : null, bh = b ? b.l.length * b.n * 1.36 + m * .5 : 0
  // the words sit at the bottom, where the eye ends up, except on a list or countdown, which read from the top
  let y = list || a.kind == 'count' ? from : end - th - bh
  x.font = `850 ${t.n}px ${HEAD}`; t.l.forEach((s, i) => x.fillText(s, m, y + (i + 1) * t.n * 1.02 - t.n * .16)); y += th + m * .5
  if (b) { x.font = `600 ${b.n}px ${TEXT}`; b.l.forEach((s, i) => x.fillText(s, m, y + (i + 1) * b.n * 1.36 - b.n * .36)) }
}
export const save = (cv: HTMLCanvasElement, name: string) => new Promise<void>((yes, no) => cv.toBlob(b => { if (!b) return no(new Error('That picture couldn’t be made.')); const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = (name.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'hwi') + '.png'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); yes() }, 'image/png'))
/** A Google Drive file link as a picture address. It only shows if the file is shared with “Anyone with the link”. Other links pass through. */
export const pic = (url: string, w = 1200) => { const m = /^https:\/\/(?:drive|docs)\.google\.com\/(?:file\/d\/|open\?(?:.*&)?id=|uc\?(?:.*&)?id=|thumbnail\?(?:.*&)?id=)([\w-]{10,})/.exec(url ?? ''); return m ? `https://drive.google.com/thumbnail?id=${m[1]}&sz=w${w}` : url }
