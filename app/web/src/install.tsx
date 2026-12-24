import { useEffect, useState } from 'react'
import { Panel, refresh, toast } from './ui'

// Chrome and Edge offer this once, early, so it's kept until someone asks to install.
let ask: any = null
addEventListener('beforeinstallprompt', e => { e.preventDefault(); ask = e; dispatchEvent(new Event('can-install')) })
addEventListener('appinstalled', () => { ask = null; dispatchEvent(new Event('can-install')); toast('Installed. Look for HWI SIST with your apps.') })
const installed = () => matchMedia('(display-mode: standalone)').matches || (navigator as any).standalone === true
// A new tab is a browser tab with an address bar. Inside the installed app our own pages open in place instead, and Back returns.
addEventListener('click', e => { const a = (e.target as Element).closest?.<HTMLAnchorElement>('a[target=_blank]'); if (a && installed() && a.origin == location.origin && !a.pathname.startsWith('/api/')) a.removeAttribute('target') }, true)
const apple = /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Mac/.test(navigator.userAgent) && navigator.maxTouchPoints > 1)

/** The "Install the app" step. It only shows where installing works and hasn't been done. */
export function Install({ how }: { how: () => void }) {
  const [, again] = useState(0)
  useEffect(() => { const f = () => again(n => n + 1); addEventListener('can-install', f); return () => removeEventListener('can-install', f) }, [])
  if (installed() || (!ask && !apple)) return null
  return <button onClick={async () => { if (!ask) return how(); const a = ask; ask = null; await a.prompt(); await a.userChoice; dispatchEvent(new Event('can-install')) }}>Install the app</button>
}
/** iPhones and iPads have no install button of their own, so say where it is. */
export const HowTo = ({ close }: { close: () => void }) => <Panel title="Install on your iPhone or iPad" close={close}><ol className="howto"><li>Open this page in Safari.</li><li>Tap the Share button.</li><li>Choose <b>Add to Home Screen</b>, then <b>Add</b>.</li></ol><p className="hint">Sign in once more when you open it from your home screen.</p></Panel>

/** An installed app has no reload button, so it says when it's offline or out of date, and catches up when someone comes back to it. */
export function Fresh() {
  const [off, setOff] = useState(!navigator.onLine), [old, setOld] = useState(false)
  useEffect(() => {
    if (import.meta.env.PROD) navigator.serviceWorker?.register('/sw.js', { scope: '/app' }).catch(() => {})
    let left = Date.now()
    const mine = document.querySelector<HTMLScriptElement>('script[type=module][src*="/app-assets/"]')?.getAttribute('src')
    const net = () => { setOff(!navigator.onLine); if (navigator.onLine) refresh() }
    const back = async () => { if (document.hidden) { left = Date.now(); return } if (Date.now() - left < 3e5) return; left = Date.now(); refresh()
      try { const r = await fetch('/app', { cache: 'no-store' }), t = r.ok ? await r.text() : ''; if (mine && t.includes('/app-assets/') && !t.includes(mine)) setOld(true) } catch { /* offline: the bar already says so */ } }
    addEventListener('online', net); addEventListener('offline', net); document.addEventListener('visibilitychange', back)
    return () => { removeEventListener('online', net); removeEventListener('offline', net); document.removeEventListener('visibilitychange', back) }
  }, [])
  return <div role="status">{off ? <p className="demo">You’re offline. New changes won’t save until you’re back.</p> : old && <p className="demo">There’s a newer version of the app. <button className="link" onClick={() => location.reload()}>Update now</button></p>}</div>
}
