import { useEffect, useRef, useState } from 'react'
import { DOT, VIEW, paint } from './tomorrow'

const calm = () => matchMedia('(prefers-reduced-motion:reduce)').matches
const was = () => { try { return localStorage.getItem('hwi-awake') == '1' } catch { return false } }

/** Tomorrow asleep on the page with your idea on its paw. Poke the idea and the film opens out of it; watch it through and it stays awake. */
export function Nap() {
  const cv = useRef<HTMLCanvasElement>(null), hit = useRef<HTMLButtonElement>(null), film = useRef<HTMLDialogElement>(null), vid = useRef<HTMLVideoElement>(null), bar = useRef<HTMLElement>(null)
  const [awake, setAwake] = useState(was), [open, setOpen] = useState(false), [paused, setPaused] = useState(false), [bad, setBad] = useState(false), [wide, setWide] = useState(false)
  const s = useRef({ wake: awake ? 1 : 0, peek: 0, bite: 0, near: false, look: [0, 0], awake, open: false, closing: false, dirty: true }).current
  s.awake = awake

  // the scene. It stops drawing when it's off screen, or when the film covers it.
  useEffect(() => {
    const c = cv.current!, g = c.getContext('2d')!, still = calm(); let id = 0, seen = true, last = 0, k = 1
    const size = () => { const w = c.clientWidth, d = Math.min(devicePixelRatio, 2); c.width = Math.round(w * d); c.height = Math.round(w * d * VIEW.h / VIEW.w); k = c.width / VIEW.w; s.dirty = true }
    const loop = (ms: number) => {
      id = requestAnimationFrame(loop); if (!seen || s.open && !s.closing || ms - last < 30 || still && !s.dirty) return
      const f = still ? 1 : Math.min(.1, (ms - last) / 1000) * 7; last = ms; s.dirty = false
      s.wake += ((s.awake ? 1 : 0) - s.wake) * Math.min(1, f * .7); s.peek += ((s.near ? 1 : 0) - s.peek) * Math.min(1, f); if (s.wake > .995) s.wake = 1; if (s.wake < .005) s.wake = 0
      paint(g, k, still ? 1 : ms / 1000, s.wake, s.peek, s.look, s.bite)
    }
    const move = (e: PointerEvent) => { const b = hit.current!.getBoundingClientRect(), x = e.clientX - b.left - b.width / 2, y = e.clientY - b.top - b.height / 2; s.look = [Math.max(-1, Math.min(1, x / 260)), Math.max(-1, Math.min(1, y / 260))]; s.near = Math.hypot(x, y) < 230; s.dirty = true }
    const ro = new ResizeObserver(size), io = new IntersectionObserver(l => { seen = l[0].isIntersecting }); ro.observe(c); io.observe(c); addEventListener('pointermove', move)
    size(); id = requestAnimationFrame(loop)
    return () => { cancelAnimationFrame(id); ro.disconnect(); io.disconnect(); removeEventListener('pointermove', move) }
  }, [])
  useEffect(() => { s.dirty = true }, [awake])

  /** A circle around the dot, for the film to open from and close back into. */
  const iris = (big: boolean) => { const b = hit.current!.getBoundingClientRect(), x = b.left + b.width / 2, y = b.top + b.height / 2; return `circle(${big ? Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y)) + 4 : 0}px at ${x}px ${y}px)` }
  const play = () => {
    const d = film.current!, v = vid.current!
    // play() has to be called inside the tap itself, or phones refuse the sound
    setBad(false); setPaused(false); s.closing = false
    // two cuts of the same film: 16:9 for a wide screen, tall for a phone held upright
    const w = innerWidth > innerHeight, src = w ? '/film/tomorrow-wide-1080.mp4' : '/film/tomorrow-1080.mp4'; setWide(w); if (v.getAttribute('src') != src) v.src = src; else v.currentTime = 0
     v.play().catch(e => { if (e.name != 'AbortError') setPaused(true) })
    if (calm()) { d.showModal(); s.open = true; return setOpen(true) }
    s.bite = 1
    d.showModal(); s.open = true; setOpen(true); s.closing = true
    d.animate({ clipPath: [iris(false), iris(false), iris(true)] }, { duration: 1000, easing: 'cubic-bezier(.7,0,.2,1)', fill: 'backwards' }).finished.then(() => { if (s.open) s.closing = false; s.bite = 0 }, () => {})
  }
  const shut = () => {
    const d = film.current!, v = vid.current!; if (!d.open || s.closing && !s.open) return
    const woke = v.ended || v.currentTime > 50; s.closing = true; s.open = false; s.bite = 0; s.near = false; v.pause()
    const end = () => { d.close(); s.closing = false; setOpen(false); if (woke) { setAwake(true); try { localStorage.setItem('hwi-awake', '1') } catch {} } hit.current?.focus({ preventScroll: true }) }
    if (calm()) return end()
    d.animate({ clipPath: [iris(true), iris(false)] }, { duration: 620, easing: 'cubic-bezier(.7,0,.2,1)', fill: 'forwards' }).finished.then(a => { end(); a.cancel() }, end)
  }
  const flip = () => { const v = vid.current!; v.paused ? v.play().catch(() => {}) : v.pause() }

  // the page behind stays put while the film is up
  useEffect(() => {
    if (!open) return
    const h = document.documentElement.style, o = h.overflow; h.overflow = 'hidden'
    return () => { h.overflow = o }
  }, [open])

  const at = (v: number, of: number) => v / of * 100 + '%'
  return <div className="nap">
    <canvas ref={cv} aria-hidden="true" />
    <button ref={hit} type="button" onClick={play} onFocus={() => { s.near = true; s.dirty = true }} onBlur={() => { s.near = false; s.dirty = true }} style={{ left: at(DOT.x - VIEW.x, VIEW.w), top: at(DOT.y - VIEW.y - (awake ? 110 : 0), VIEW.h) }}>
      <span className="poke"><b>{awake ? 'Watch it again' : 'Poke your idea'}</b><small>1 minute film, with sound</small></span>
    </button>
    <dialog ref={film} className="film" aria-label="Tomorrow, a one minute film about HWI SIST" onCancel={e => { e.preventDefault(); shut() }} onClick={e => { if (e.target == e.currentTarget) shut() }}>
      <div className={wide ? 'tall wide' : 'tall'}><video ref={vid} preload="none" playsInline onClick={flip} onEnded={shut} onPlay={() => setPaused(false)} onPause={() => setPaused(true)} onError={() => setBad(true)} onTimeUpdate={e => { const v = e.currentTarget; if (bar.current && v.duration) bar.current.style.transform = `scaleX(${v.currentTime / v.duration})` }} /><i ref={bar} /></div>
      {bad && <p role="alert">The film didn’t load. Close this and try again.</p>}
      <div className="fbar"><button type="button" onClick={flip}>{paused ? 'Play' : 'Pause'}</button><button type="button" onClick={shut}>Close</button></div>
    </dialog>
  </div>
}
