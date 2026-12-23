// The words on the welcome screens. No browser code in here, so the tests can read it.
/** "M. Mithul Raj" is Mithul and "K. Gopi" is Gopi: initials aren't what people are called. */
export const first = (name: string) => { const w = name.trim().split(/\s+/); return w.find(x => x.replace(/\./g, '').length > 2 && !/^.\./.test(x)) ?? w.find(x => x.replace(/\./g, '').length > 1) ?? w[0] }
/** Letters in the longest word, so a headline can shrink to keep a long name in one piece. */
export const longest = (s: string) => Math.max(...s.split(/\s+/).map(w => w.length))
export const greet = (name: string, hour: number) => hour < 5 ? `Still up, ${name}?` : `Good ${hour < 12 ? 'morning' : hour < 17 ? 'afternoon' : 'evening'}, ${name}.`
const midnight = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate())
/** Counts calendar days, so 11 PM to 9 AM is tomorrow. */
export const inDays = (at: string | Date, now = new Date()) => { const n = Math.round((+midnight(new Date(at)) - +midnight(now)) / 864e5); return n <= 0 ? 'today' : n == 1 ? 'tomorrow' : `in ${n} days` }
type State = { things: number; late: number; event?: { id: number; title: string; status: string; starts_at?: string | null } | null }
export function news({ things, late, event }: State, now = new Date()) {
  const n = (x: number, w: string) => `${x} ${w}${x == 1 ? '' : 's'}`
  const work = !things ? 'Nothing’s waiting on you.' : late ? `${n(things, 'thing')} to finish, and ${late == things ? things == 1 ? 'it’s' : 'they’re all' : late == 1 ? 'one is' : late + ' are'} late.` : `${n(things, 'thing')} to finish.`
  if (event?.status == 'live') return { lead: `${event.title} is happening now.`, more: things ? work : '' }
  return { lead: work, more: event?.starts_at && +new Date(event.starts_at) > +now ? `${event.title} is ${inDays(event.starts_at, now)}.` : '' }
}

const TEAM: Record<string, string[]> = {
  content: ['If it isn’t posted, did it even happen?', 'The caption is done. The fourth rewrite isn’t.'],
  design: ['Two pixels left. No, the other left.', 'final_FINAL_v7. We believe you.'],
  tech: ['It works on your machine. Now make it work on ours.', 'It’s always the semicolon. Except when it’s DNS.'],
  events: ['If nobody noticed the problem, you fixed it.', 'Somebody has to know where the extension boards are.'],
  pr: ['You turn “maybe” into “how much?”', 'One more follow-up. A friendly one.'],
  top: ['The buck stops here. So does the group chat.', 'Everyone has a quick question. You have the answers.'],
}
/** One line in the club's voice. It stays the same all day, and sometimes it's their own 2:07 AM answer. */
export function quip(me: { team?: string | null; late?: string }, now = new Date()) {
  const own = me.late?.trim(), day = Math.floor((+midnight(now) - now.getTimezoneOffset() * 6e4) / 864e5), l = TEAM[me.team ?? 'top'] ?? ['Nobody builds alone here.', 'Six bars. One of them is you.']
  return own && own.length <= 80 && day % 3 == 0 ? `You at 2:07 AM: “${own}”` : l[day % l.length]
}
