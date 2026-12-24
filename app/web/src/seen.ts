import { day0 } from './ui'
// ---------- the daily hello: once a day, on this device
const KEY = 'hwi-hello'
export const seenToday = (id: number) => { try { return localStorage.getItem(KEY) == id + ' ' + day0() } catch { return false } }
export const sawToday = (id: number) => { try { localStorage.setItem(KEY, id + ' ' + day0()) } catch {} }
