// The app comes in parts, so someone opening an event page doesn't download the whole crew app first.
// After an update the old parts are gone from the server. A page that was already open finds that out here,
// and gets the new version by reloading, once. It never reloads over something being typed, and never twice in a row.
import { createElement, useEffect, useState, type ComponentType } from 'react'

const LOAD: Record<string, () => Promise<ComponentType<any>>> = {
  public: () => import('./public').then(m => m.Public), welcome: () => import('./welcome').then(m => m.Welcome),
  today: () => import('./today').then(m => m.Today), work: () => import('./work').then(m => m.Work), events: () => import('./events').then(m => m.Events),
  people: () => import('./people').then(m => m.People), money: () => import('./money').then(m => m.Money), club: () => import('./club').then(m => m.ClubPages),
}
/** The parts that are here and ready to draw. */
export const have: Record<string, ComponentType<any>> = {}
const coming: Record<string, Promise<void> | undefined> = {}
export const bring = (name: string) => have[name] ? Promise.resolve() : coming[name] ??= LOAD[name]().then(C => { have[name] = C }, e => { coming[name] = undefined; throw e })

let typed = false
addEventListener('input', () => { typed = true }, true)
const KEY = 'hwi-reloaded', mine = document.querySelector<HTMLScriptElement>('script[type=module][src*="/app-assets/"]')?.getAttribute('src')
/** Something didn't load. If that's because there's a newer version, start it. A bad connection is left alone. */
async function recover() {
  try {
    const t = await (await fetch('/app', { cache: 'no-store' })).text()
    if (typed || !mine || !t.includes('/app-assets/') || t.includes(mine) || sessionStorage.getItem(KEY) == mine) return
    sessionStorage.setItem(KEY, mine); location.reload(); await new Promise(() => {})
  } catch { /* offline, or a browser that keeps nothing: the page says what to do instead */ }
}
/** A big library, fetched the first time something needs it. */
export const lib = <T,>(load: () => Promise<T>) => load().catch(async e => { await recover(); throw e }) as Promise<T>
/** 'yes' once every part this screen needs is here. Until then the caller keeps showing the screen before it. */
export function useParts(names: string[]) {
  const [bad, setBad] = useState(''), [, again] = useState(0), key = names.join()
  useEffect(() => {
    typed = false; if (names.every(n => have[n])) return
    let on = true; setBad('')
    Promise.all(names.map(bring)).then(() => { if (on) again(n => n + 1) }, async () => { if (on) await recover(); if (on) setBad(key) })
    return () => { on = false }
  }, [key])
  return names.every(n => have[n]) ? 'yes' : bad == key ? 'no' : 'wait'
}
/** One thing out of a part, usable like any other component. It draws nothing until the part is here. */
export function later<P extends object>(load: () => Promise<ComponentType<P>>) {
  let C: ComponentType<P> | undefined
  return function Later(p: P) {
    const [, again] = useState(0)
    useEffect(() => { let on = true; if (!C) lib(load).then(x => { C = x; if (on) again(n => n + 1) }, () => {}); return () => { on = false } }, [])
    return C ? createElement(C, p) : null
  }
}
/** Gets the rest of the crew app while nobody's waiting, so moving around is instant even when the hall's Wi-Fi isn't. */
export async function rest(names: string[]) {
  if ((navigator as any).connection?.saveData) return
  for (const n of names) { await new Promise<void>(r => 'requestIdleCallback' in window ? requestIdleCallback(() => r(), { timeout: 4000 }) : setTimeout(r, 1500)); await bring(n).catch(() => {}) }
}
