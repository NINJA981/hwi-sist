export type Row = Record<string, any>
type Runner = { query: (sql: string, p?: any[]) => Promise<{ rows: any[] }> }
export type Q = ReturnType<typeof wrap>
export type Db = Q & { tx: <T>(f: (q: Q) => Promise<T>) => Promise<T>; close: () => Promise<void> }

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
const lead = ['club.view', 'post.write', 'tasks.manage', 'meetings.manage', 'events.propose', 'events.manage', 'recruit.view', 'money.request', 'library.write']
const ROLES: [string, string, number, boolean, string[]][] = [
  // rank 1 is full control: these two roles always hold every permission, and at least one such person must exist
  ['president', 'President', 1, true, all],
  ['vice', 'Vice President', 1, true, all],
  ['executive', 'Executive team', 2, true, all.filter(c => c != 'delete')],
  ['lead', 'Department lead', 3, false, lead],
  // One lead role per department. Each only adds what that team needs on top of a department lead.
  ['lead-content', 'Content lead', 3, false, [...lead, 'outbox.send']],
  ['lead-design', 'Design lead', 3, false, lead],
  ['lead-tech', 'Technical lead', 3, false, lead],
  ['lead-events', 'Events lead', 3, false, [...lead, 'certificates.issue']],
  ['lead-pr', 'PR & Sponsorship lead', 3, false, [...lead, 'sponsors.manage']],
  ['member', 'Member', 4, false, ['club.view', 'events.propose', 'money.request', 'library.write']],
  ['volunteer', 'Event volunteer', 5, false, []],
]
const TEAMS = [['content', 'Social Media & Content', '#2747f5', '#ffffff'], ['design', 'Design & Editing', '#dc2a12', '#ffffff'], ['tech', 'Technical', '#007d52', '#ffffff'], ['events', 'Event Management', '#7a2ff0', '#ffffff'], ['pr', 'Sponsorship & PR', '#ff7ab8', '#09090b']]

/** Roles, teams and settings a new club starts with. Safe to run again: it never overwrites. */
export async function seed(d: Q) {
  for (const [id, name, rank, at, caps] of ROLES) await d.all('insert into roles(id,name,rank,all_teams,caps) values($1,$2,$3,$4,$5) on conflict do nothing', [id, name, rank, at, JSON.stringify(caps)])
  for (const [i, t] of TEAMS.entries()) await d.all('insert into teams(id,name,color,ink,pos) values($1,$2,$3,$4,$5) on conflict do nothing', [...t, i])
  const defaults = {
    term: '2026–27', recruiting: false,
    form: [{ label: 'Why do you want to join?', type: 'long', required: true }, { label: 'Something you made, fixed or organised', type: 'long', required: false }],
    rubric: ['Curiosity', 'Follow-through', 'Works with people', 'Skill for the role'],
  }
  for (const [k, v] of Object.entries(defaults)) await d.all('insert into settings values($1,$2) on conflict do nothing', [k, JSON.stringify(v)])
}
