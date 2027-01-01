// The emails the site writes to people who register. The crew can rewrite each one; whatever they leave empty stays as written here.
import type { Row } from './db.ts'

export const MAIL_KINDS = ['ticket', 'waitlist', 'review', 'promoted', 'reminder'] as const
export type MailKind = typeof MAIL_KINDS[number]
/** {ticket} is the person's own link. {where} is “ at the place”, or nothing when there's no place yet. */
export const MAILS: Record<MailKind, { subject: string; body: string }> = {
  ticket: { subject: 'Your ticket: {event}', body: 'Hi {name},\n\nYou’re in for {event}. Bring this ticket.\n\n{ticket}' },
  waitlist: { subject: 'You’re on the waiting list: {event}', body: 'Hi {name},\n\n{event} is full right now. You’re on the waiting list, in order.\n\n{ticket}' },
  review: { subject: 'We have your registration: {event}', body: 'Hi {name},\n\nThanks for registering for {event}. The crew looks at every registration and will write to you soon.\n\n{ticket}' },
  promoted: { subject: 'You’re in: {event}', body: 'Hi {name},\n\nA seat opened up for {event} and it’s yours.\n\nYour ticket: {ticket}' },
  reminder: { subject: 'Coming up: {event}', body: 'Hi {name},\n\n{event} starts {when}{where}.\n\nHave your ticket ready at the door: {ticket}\n\nCan’t come? Open that link and give your seat to someone who is waiting.' },
}
const fill = (t: string, v: Row) => t.replace(/\{(name|event|ticket|when|place|where|team)\}/g, (_, k) => String(v[k] ?? ''))
/** One email, from the crew's words if they wrote any. The ticket link is always in it, even if their words left it out. */
export function letter(e: Row, kind: MailKind, v: { name: string; ticket: string; when?: string; team?: string }) {
  const own = e.reg?.emails?.[kind] ?? {}, t = MAILS[kind], vars = { ...v, event: e.title, place: e.place ?? '', where: e.place ? ` at ${e.place}` : '' }
  const body = fill(own.body?.trim() || t.body, vars)
  return { subject: fill(own.subject?.trim() || t.subject, vars), body: body.includes(v.ticket) ? body : `${body}\n\nYour ticket: ${v.ticket}` }
}
