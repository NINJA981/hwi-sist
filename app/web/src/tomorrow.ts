// Tomorrow, the sleepy giant from the recruitment film, drawn live. The shapes are the film's own (film/lib.js), cut down to what the join page needs.
let g: CanvasRenderingContext2D
const TAU = Math.PI * 2, INK = '#09090b', Y = '#fac800', FUR = '#efe6ff', FUR2 = '#d3c2f7', FUR3 = '#b7a0ea', PINK = '#ff9fc9', CHEEK = '#ffb9d8', GREY = '#8d86a0'
const TEAM = ['#2747f5', '#dc2a12', '#007d52', '#7a2ff0', '#ff7ab8'], DULL = ['#5f6db8', '#b0645c', '#4f8672', '#7d63b5', '#c590ac']
const cl = (v: number, a = 0, b = 1) => v < a ? a : v > b ? b : v, lerp = (a: number, b: number, u: number) => a + (b - a) * u
const back = (u: number) => 1 + 2.7 * (u - 1) ** 3 + 1.7 * (u - 1) ** 2
const rnd = (i: number, k = 0) => { const s = Math.sin(i * 127.1 + k * 311.7 + 74.7) * 43758.5453; return s - Math.floor(s) }
const rgb = (h: string) => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16))
const mix = (a: string, b: string, u: number) => { if (u <= 0) return a; if (u >= 1) return b; const q = rgb(b); return '#' + rgb(a).map((v, i) => Math.round(lerp(v, q[i], u)).toString(16).padStart(2, '0')).join('') }
const disc = (x: number, y: number, r: number, f: string) => { g.fillStyle = f; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill() }
const oval = (x: number, y: number, rx: number, ry: number, f: string, rot = 0) => { g.fillStyle = f; g.beginPath(); g.ellipse(x, y, Math.max(0, rx), Math.max(0, ry), rot, 0, TAU); g.fill() }
const line = (w: number) => { g.strokeStyle = INK; g.lineWidth = w; g.lineCap = 'round'; g.lineJoin = 'round' }
const arc = (x: number, y: number, r: number, a: number, b: number) => { g.beginPath(); g.arc(x, y, r, a * Math.PI, b * Math.PI); g.stroke() }

function eyes(w: number, eye: number, look: number[]) {
  const r = w * .165, dx = w * .235
  for (const s of [-1, 1]) {
    if (eye < .12) { line(w * .075); arc(s * dx, -r * .3, r * .75, .15, .85); continue }
    disc(s * dx, 0, r * Math.max(1, eye), '#fff'); disc(s * dx + look[0] * r * .42, look[1] * r * .42, r * .54, INK)
  }
}
type Mood = 'sleep' | 'one' | 'oh' | 'glee'
function idea(x: number, y: number, r: number, col: string, mood: Mood, look = [0, 0], rot = 0, sx = 1, sy = 1) {
  g.save(); g.translate(x, y); g.rotate(rot); g.scale(sx, sy); disc(0, 0, r, col); line(r * .1)
  const e = r * .33, lx = look[0] * r * .16, ly = look[1] * r * .16 - r * .08
  for (const s of [-1, 1]) {
    if (mood == 'sleep' || mood == 'one' && s < 0) arc(s * e, r * -.02, r * .17, .12, .88)
    else if (mood == 'glee') arc(s * e + lx, ly + r * .08, r * .17, 1.12, 1.88)
    else if (mood == 'one') { disc(s * e, -r * .04, r * .24, '#fff'); disc(s * e + look[0] * r * .08, -r * .04 + look[1] * r * .08, r * .13, INK) }
    else disc(s * e + lx, ly, r * .14, INK)
  }
  if (mood == 'glee') { g.beginPath(); g.arc(lx, ly + r * .2, r * .27, .1 * Math.PI, .9 * Math.PI); g.closePath(); g.fillStyle = INK; g.fill() }
  if (mood == 'oh') oval(lx, ly + r * .42, r * .13, r * .17, INK)
  if (mood == 'one') arc(r * .06, r * .3, r * .2, .15, .7)
  if (mood == 'sleep') { g.beginPath(); g.moveTo(-r * .1, r * .38); g.lineTo(r * .1, r * .38); g.stroke() }
  g.restore()
}
function lock(p: Path2D, x: number, y: number, a: number, len: number, w: number) {
  const c = Math.cos(a), s = Math.sin(a), q = (u: number, v: number): [number, number] => [x + u * c - v * s, y + u * s + v * c]
  p.moveTo(...q(0, -w)); p.quadraticCurveTo(...q(len * .7, -w * .9), ...q(len, w * .35)); p.quadraticCurveTo(...q(len * .45, w * .9), ...q(0, w)); p.closePath()
}
const fur = (id: number, rx: number, ry: number, n: number, len: number) => ({ rx, ry, len, L: Array.from({ length: n * 2 }, (_, i) => ({ a: (i % n) / n * TAU + rnd(i, id) * .05, l: .7 + rnd(i, id + .3) * .6, ph: rnd(i, id + .7) * TAU, back: i < n })) })
const makeCoat = (id: number, rx: number, ry: number, n: number, a0 = 1.2) => Array.from({ length: n }, (_, i) => { const a = rnd(i, id) * TAU, r = Math.sqrt(rnd(i, id + .2)) * .9; return [Math.cos(a) * rx * r, Math.sin(a) * ry * r, a0 + rnd(i, id + .4) * .5, 30 + rnd(i, id + .6) * 26, rnd(i, id + .8) * TAU] })
function furry(f: ReturnType<typeof fur>, cx: number, cy: number, t: number, rot = 0) {
  g.save(); g.translate(cx, cy); g.rotate(rot)
  for (const b of [true, false]) {
    const p = new Path2D()
    for (const l of f.L) if (l.back == b) { const k = b ? 1 : .985, c = Math.cos(l.a), s = Math.sin(l.a); lock(p, c * f.rx * k, s * f.ry * k, Math.atan2(s / f.ry, c / f.rx) + .55 + .07 * Math.sin(t * 2.1 + l.ph + l.a * 3), f.len * (b ? 1.15 : 1) * l.l, 24) }
    g.fillStyle = b ? FUR3 : FUR; g.fill(p)
  }
  oval(0, 0, f.rx, f.ry, FUR); g.restore()
}
function coat(ls: number[][], cx: number, cy: number, t: number) { const p = new Path2D(); for (const [x, y, a, l, ph] of ls) lock(p, cx + x, cy + y, a + .08 * Math.sin(t * 1.7 + ph), l, 6); g.fillStyle = FUR2; g.fill(p) }
function tuft(x: number, y: number, t: number, id: number, deep = 58) {
  for (const b of [1, 0]) { const p = new Path2D(); for (let i = -5; i <= 5; i++) if ((i & 1) == b) lock(p, x + i * 16, y - (34 - Math.abs(i) * 5 - rnd(i + 9, id) * 10), -Math.PI / 2 + i * .13 + .05 * Math.sin(t * 2 + i), 46 + rnd(i + 5, id) * 22, 14); g.fillStyle = b ? FUR : FUR2; g.fill(p) }
  oval(x, y + deep - 32, 96, deep, FUR)
}
const F = { body: fur(1, 640, 560, 120, 74), head: fur(2, 372, 318, 84, 66), ear: fur(3, 78, 84, 30, 40), paw: fur(4, 300, 86, 74, 40), bodyC: makeCoat(6, 520, 420, 150), headC: makeCoat(7, 260, 110, 34, 1.35) }
const NAP = [[150, 1010, .26, 0], [330, 1120, -.3, 1], [60, 1290, .42, 2], [545, 1165, .36, 3], [800, 1270, .3, 4]]
/** Where the visitor's own idea sleeps: on the paw. In the scene's units, with the ground at 1640. */
export const DOT = { x: 455, y: 1432, r: 104 }
/** The part of the scene the canvas shows: left, top, width, height. The paw hangs 110 below the ground. */
export const VIEW = { x: -270, y: 165, w: 1490, h: 1625, ground: 1640 }

/** wake: 0 asleep, 1 up on its feet. peek: 0 to 1, how far one eye has opened. look: where it's looking, -1 to 1. */
export function paint(c: CanvasRenderingContext2D, k: number, t: number, wake: number, peek: number, look: number[], bite: number) {
  g = c; g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, g.canvas.width, g.canvas.height); g.setTransform(k, 0, 0, k, -VIEW.x * k, -VIEW.y * k)
  const br = 1 + .012 * Math.sin(t * 1.9), u = back(cl(wake)), up = wake > .3
  g.save(); g.translate(470, 1640); g.scale(1, br); g.translate(-470, -1640)
  furry(F.body, 470, 1130, t); coat(F.bodyC, 420, 1180, t)
  NAP.forEach(([x, y, r, n], i) => {
    const h = 190, rot = r * (1 - u), b = Math.sin(t * 1.9 + i) * 3, hop = up ? Math.abs(Math.sin(t * 5 + i * 1.3)) * 26 * wake : 0, cy = y + b - u * 40 - hop
    g.save(); g.translate(x, cy); g.rotate(rot); g.fillStyle = mix(DULL[n], TEAM[n], cl(wake * 2)); g.fillRect(-30, -h, 60, h); g.translate(0, -h + 37); eyes(60, up ? 1.1 : 0, [0, -.8]); g.restore()
    idea(x + Math.sin(rot) * h + lerp(r > 0 ? 40 : -40, 0, u), cy - Math.cos(rot) * h + lerp(62, -36, u) - hop * .25, lerp(25, 34, u), mix(GREY, TEAM[n], cl(wake * 2)), up ? 'glee' : 'sleep')
    tuft(x, y + b, t, i)
  })
  g.restore()
  // the head: one eye opens to see who's there
  g.save(); g.translate(560, 880 + 5 * Math.sin(t * 1.9)); g.rotate(look[0] * .025 * peek); g.translate(-560, -880); furry(F.head, 610, 590, t, -.06)
  for (const [x, y, r, s] of [[372, 338, -.5, -1], [842, 322, .42, 1]]) { const er = r + .03 * Math.sin(t * 2.3 + s) + bite * .2 * s; furry(F.ear, x, y, t, er); oval(x + s * 8, y - 22, 36, 38, PINK, er) }
  oval(610, 590, 366, 312, FUR, -.06); coat(F.headC, 610, 420, t); for (const x of [395, 838]) oval(x, 690, 62, 36, CHEEK)
  for (const [x, y, e] of [[470, 578, bite], [760, 592, Math.max(bite, peek * .55)]]) {
    if (e < .06) { line(17); arc(x, y - 4, 58, .12, .88); continue }
    const lid = y + 62 - 124 * e, hw = Math.sqrt(Math.max(0, 62 * 62 - (lid - y) ** 2))
    g.save(); g.beginPath(); g.rect(x - 90, lid, 180, 200); g.clip(); disc(x, y, 62, INK); disc(x + look[0] * 24, y + 20 + look[1] * 18, 15, Y); g.restore()
    if (e < .95) { line(17); g.beginPath(); g.moveTo(x - hw - 9, lid); g.lineTo(x + hw + 9, lid); g.stroke() }
  }
  if (bite > .3) oval(616, 742, 40, 34 * bite, INK); else { line(13); arc(572, 700, 45, .06, .8); arc(660, 700, 45, .2, .94) }
  oval(616, 668, 30, 20, INK); g.restore()
  furry(F.paw, 318, 1634, t, .02); oval(300, 1640, 104, 42, PINK); for (const [a, b] of [[440, 1606], [494, 1640], [446, 1676]]) oval(a, b, 25, 19, PINK)
  // your idea
  const { x, y, r } = DOT, hop = up ? Math.abs(Math.sin(t * 4.2)) * 46 : 0, sq = up ? Math.max(0, .12 - hop / 200) : .025 * Math.sin(t * 1.9)
  if (wake > .02) { const h = 250 * u; g.save(); g.translate(x, 1590); g.fillStyle = Y; g.fillRect(-62, -h, 124, h); g.translate(0, -h + 77); if (up) eyes(124, 1, look); g.restore() }
  const dy = wake > .02 ? 1590 - 250 * u - 128 * cl(wake) - hop : y
  idea(x + bite * 14 * Math.sin(t * 60), dy, r * lerp(1, .86, cl(wake)), mix(GREY, Y, Math.max(cl(wake * 2), bite)), up ? 'glee' : bite > .3 ? 'oh' : peek > .4 ? 'one' : 'sleep', look, up ? 0 : -.1, 1 + sq, 1 - sq)
  if (wake <= .02 && bite < .1) tuft(x, 1562, t, 7, 34)
}
