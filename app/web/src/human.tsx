import { useEffect, useRef } from 'react'
import { useApi } from './ui'
declare global { interface Window { turnstile?: { render: (e: HTMLElement, o: object) => string; remove: (id: string) => void; reset: (id: string) => void } } }
/** Its own component, so it draws when it appears on the page and not before the form has loaded. */
function Check({ site, set }: { site: string; set: (token: string, id?: string) => void }) {
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    let on = true, id = ''
    const draw = () => { if (on && box.current) { id = window.turnstile!.render(box.current, { sitekey: site, size: box.current.clientWidth < 290 ? 'compact' : 'flexible', theme: 'light', callback: (t: string) => set(t, id), 'expired-callback': () => set('', id) }); set('', id) } }
    if (window.turnstile) draw(); else {
      let s = document.querySelector<HTMLScriptElement>('#turnstile-js')
      if (!s) { s = document.createElement('script'); s.id = 'turnstile-js'; s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'; document.head.append(s) }
      s.addEventListener('load', draw)
    }
    return () => { on = false; if (id) window.turnstile?.remove(id) }
  }, [site])
  return <div className="human" ref={box} />
}
/** Cloudflare's "are you a person" check. Shows nothing until it's switched on for the site. Put `box` right above the submit button. */
export function useHuman() {
  const key = useApi('/public/state').data?.turnstile as string | null | undefined, id = useRef(''), token = useRef('')
  return {
    box: key ? <Check site={key} set={(t, i) => { token.current = t; if (i) id.current = i }} /> : null,
    head: () => { if (key && !token.current) throw new Error('Wait for the tick above the button, then try again.'); return { 'x-turnstile': token.current } },
    // each token works once, so a failed try needs a new one
    again: () => { if (!token.current) return; token.current = ''; if (id.current) window.turnstile?.reset(id.current) },
  }
}
