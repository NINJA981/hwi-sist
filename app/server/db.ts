export type Row = Record<string, any>
type Runner = { query: (sql: string, p?: any[]) => Promise<{ rows: any[] }> }
export type Q = ReturnType<typeof wrap>
export type Db = Q & { tx: <T>(f: (q: Q) => Promise<T>) => Promise<T>; close: () => Promise<void> }

/** A list inside a bigger question. Screens that refresh all day ask for everything in one go, because the free plan counts every question. */
export const list = (sql: string) => `coalesce((select json_agg(l_) from (${sql}) l_),'[]'::json)`
/** Times inside such a list arrive as Postgres writes them, so give them back as real dates. */
export const dated = (l: Row[], ...keys: string[]) => { for (const x of l) for (const k of keys) if (x[k]) x[k] = new Date(x[k]); return l }
export const wrap = (r: Runner) => ({
  all: async (sql: string, p: any[] = []) => (await r.query(sql, p)).rows,
  one: async (sql: string, p: any[] = []) => (await r.query(sql, p)).rows[0] as Row | undefined,
})

export const CAPS: Record<string, string> = {
  'club.view': 'See the club’s work, people and meetings',
  'settings.manage': 'Change roles, teams and club settings',
  'people.manage': 'Invite people and change their role',
  'post.write': 'Post announcements',
  'tasks.manage': 'Create and assign tasks for others',
  'meetings.manage': 'Schedule meetings and write minutes',
  'events.propose': 'Propose an event',
  'events.manage': 'Run events and see who registered',
  'events.approve': 'Approve or cancel events',
  'recruit.view': 'See applications for their team',
  'recruit.decide': 'Open recruitment and approve selections',
  'money.request': 'Ask for a budget or claim an expense',
  'money.approve': 'Approve and pay requests',
  'sponsors.manage': 'Work with sponsors',
  'library.write': 'Add to the library and handover notes',
  'certificates.issue': 'Issue certificates',
  'outbox.send': 'Send waiting messages',
  'history.view': 'See the club history log',
  override: 'Skip the usual steps: any stage, any order, seats past the limit',
  delete: 'Delete records for good',
}
const all = Object.keys(CAPS)
const lead = ['club.view', 'post.write', 'tasks.manage', 'meetings.manage', 'events.propose', 'events.manage', 'recruit.view', 'money.request', 'library.write', 'outbox.send']
const ROLES: [string, string, number, boolean, string[]][] = [
  // rank 1 is full control: these two roles always hold every permission, and at least one such person must exist
  ['president', 'President', 1, true, all],
  ['vice', 'Vice President', 1, true, all],
  ['executive', 'Executive team', 2, true, all.filter(c => c != 'delete')],
  ['lead', 'Department lead', 3, false, lead],
  // One lead role per department. Each only adds what that team needs on top of a department lead.
  ['lead-content', 'Content lead', 3, false, lead],
  ['lead-design', 'Design lead', 3, false, lead],
  ['lead-tech', 'Technical lead', 3, false, lead],
  ['lead-events', 'Events lead', 3, false, [...lead, 'certificates.issue']],
  ['lead-pr', 'PR & Sponsorship lead', 3, false, [...lead, 'sponsors.manage']],
  ['member', 'Member', 4, false, ['club.view', 'events.propose', 'money.request', 'library.write']],
  ['volunteer', 'Event volunteer', 5, false, []],
]
const TEAMS = [['content', 'Social Media & Content', '#2747f5', '#ffffff'], ['design', 'Design & Editing', '#dc2a12', '#ffffff'], ['tech', 'Technical', '#007d52', '#ffffff'], ['events', 'Event Management', '#7a2ff0', '#ffffff'], ['pr', 'Sponsorship & PR', '#ff7ab8', '#09090b']]

/** What every event needs before it can happen and after it ends. They become tasks once the event is approved; Club, Settings changes the list.
 * approval: needed to get it approved, so it's added when the event is sent for approval.
 * before: days before the start it's due, negative for days after the end, null for no date. */
/** The club's certificate design to start from. The name sits on its own line; {name} {event} {dates} {place} {note} {club} fill themselves in. */
export const CERTIFICATE = {
  style: 'classic', size: 'landscape', font: 'serif', paper: '#ffffff', ink: '#111111', accent: '#fac800', background: '', logo: '', org: 'HackWithIndia SIST', intro: 'This is presented to', qr: true, footer: '',
  texts: {
    participant: { heading: 'Certificate of participation', body: 'for taking part in {event}, {dates}, and seeing it through.' },
    winner: { heading: 'Certificate of achievement', body: 'for winning {note} at {event}, {dates}.' },
    crew: { heading: 'Certificate of appreciation', body: 'for helping run {event}, {dates}, as {note}.' },
    guest: { heading: 'Certificate of appreciation', body: 'with thanks for joining {event}, {dates}, as {note}.' },
  },
  signs: [] as { name: string; title: string; image: string }[],
}
export const CHECKLIST = [
  { title: 'Write the event proposal', team: 'events', before: 30, approval: true, notes: 'What it is, who it’s for, the format, the date, the place, a rough budget and who runs what. This is what gets the event approved.', steps: ['Purpose and audience', 'Format and schedule', 'Rough budget', 'Crew and who leads each part'] },
  { title: 'Get permission from the college', team: 'events', before: 25, approval: true, notes: 'A signed permission letter or circular from the department, and the faculty coordinator on board.', steps: ['Letter drafted', 'Signed by the HOD or dean', 'Faculty coordinator confirmed'] },
  { title: 'Book the venue', team: 'events', before: 21, notes: 'Room, seats, projector, power points and Wi-Fi, for every day of the event.', steps: [] },
  { title: 'Ask for a budget', team: 'events', before: 21, notes: 'Add it under Money, tied to this event, so spending can be tracked.', steps: [] },
  { title: 'Reach out to sponsors and partners', team: 'pr', before: 21, notes: '', steps: [] },
  { title: 'Make the brochure and poster', team: 'design', before: 14, notes: 'Brochure for the college and partners, poster and story sizes for social media.', steps: ['Brochure', 'Poster', 'Instagram story'] },
  { title: 'Fill in the public page and registration form', team: 'events', before: 14, notes: 'Under the event: Page for what people see, Form for what we ask them.', steps: ['Summary and description', 'Schedule', 'Registration questions', 'Seats and registration dates'] },
  { title: 'Announce it', team: 'content', before: 10, notes: 'Social media, WhatsApp groups and class representatives, with the registration link.', steps: [] },
  { title: 'Assign the crew and their jobs', team: 'events', before: 5, notes: 'Only assigned crew can check people in.', steps: [] },
  { title: 'Arrange food, sound, power and Wi-Fi', team: 'tech', before: 3, notes: '', steps: [] },
  { title: 'Get the certificates ready', team: 'design', before: 3, notes: 'Certificates are issued from the Report tab once the event is finished.', steps: [] },
  { title: 'Remind everyone who registered', team: 'content', before: 1, notes: 'Use “Write to everyone” on the Registrations tab.', steps: [] },
  { title: 'Take photos during the event', team: 'content', before: 0, notes: 'Wide shots of the room, people at work, and the winners. Geotagged photos help the report.', steps: [] },
  { title: 'Write the event report', team: 'events', before: -3, notes: 'Attendance, photos, feedback, spending and what we learned. The Report tab has the numbers.', steps: ['Attendance and photos', 'Feedback summary', 'What we learned', 'Sent to the faculty coordinator'] },
  { title: 'Post the recap', team: 'content', before: -3, notes: '', steps: [] },
  { title: 'Settle the money and upload receipts', team: 'events', before: -7, notes: 'Every expense claimed under Money, with its receipt.', steps: [] },
]

/** Roles, teams and settings a new club starts with. Safe to run again: it never overwrites. */
export async function seed(d: Q) {
  for (const [id, name, rank, at, caps] of ROLES) await d.all('insert into roles(id,name,rank,all_teams,caps) values($1,$2,$3,$4,$5) on conflict do nothing', [id, name, rank, at, JSON.stringify(caps)])
  for (const [i, t] of TEAMS.entries()) await d.all('insert into teams(id,name,color,ink,pos) values($1,$2,$3,$4,$5) on conflict do nothing', [...t, i])
  const defaults = {
    term: '2026–27', recruiting: false,
    form: [{ label: 'Why do you want to join?', type: 'long', required: true }, { label: 'Something you made, fixed or organised', type: 'long', required: false }],
    rubric: ['Curiosity', 'Follow-through', 'Works with people', 'Skill for the role'],
    checklist: CHECKLIST,
    certificate: CERTIFICATE,
  }
  for (const [k, v] of Object.entries(defaults)) await d.all('insert into settings values($1,$2) on conflict do nothing', [k, JSON.stringify(v)])
}
