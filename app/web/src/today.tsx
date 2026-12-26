import { A, Busy, Empty, Head, Load, Ring, TeamTag, act, date, due, plural, useApi, useClub, when, type Row } from './ui'
import { STATUS } from './work'

const LINK: Record<string, [string, string]> = { event: ['/app/events/', 'Approve this event'], decide: ['/app/events/', 'The vote is in. Decide what happens next'], voted: ['/app/events/', 'Everyone has voted. End the vote to see the result'], money: ['/app/money?request=', 'Decide on this request'], applicant: ['/app/people/recruiting?applicant=', 'Approve this person'], task: ['/app/work?task=', 'Check this work'], content: ['/app/work/content?post=', 'Say yes to this post'] }
/** Everything waiting on this person, most urgent first. */
export function todo(d: Row): Row[] {
  const wait = d.waiting.map((w: Row) => ({ key: w.kind + w.id, title: w.title, sub: LINK[w.kind][1], href: LINK[w.kind][0] + w.id, v: .75 }))
  const mine = d.tasks.map((t: Row) => ({ key: 't' + t.id, title: t.title, sub: due(t.due)?.text ?? 'No deadline', late: due(t.due)?.late, href: '/app/work?task=' + t.id, v: STATUS[t.status][1], task: t }))
  const chat = d.interviews.map((a: Row) => ({ key: 'i' + a.id, title: 'Interview ' + a.name, sub: when(a.interview_at) + (a.interview_place ? ', ' + a.interview_place : ''), href: '/app/people/recruiting?applicant=' + a.id, v: .5 }))
  const votes = d.votes.map((e: Row) => ({ key: 'v' + e.id, title: e.title, sub: 'Vote on this idea', href: '/app/events/' + e.id, v: .1 }))
  const soon = mine.filter((m: Row) => m.task.due && +new Date(m.task.due) < Date.now() + 864e5), rest = mine.filter((m: Row) => !soon.includes(m))
  return [...soon, ...wait, ...chat, ...votes, ...rest]
}
export function Today() {
  const c = useClub(), q = useApi('/today')
  return <Load q={q}>{d => {
    const all = todo(d), next = all[0], n = all.length
    return <><Head title={n ? `${plural(n, 'thing')} to finish` : 'Nothing’s waiting on you'} />
      {next ? <section className="next"><Ring v={next.v} size={96} /><div><h2>{next.title}</h2><p>{next.sub}</p></div><div className="acts">{next.task && <Busy run={() => act('/tasks/' + next.task.id, 'PATCH', { status: 'done' }, 'Finished. One less.')}>Mark finished</Busy>}<A className="btn line" href={next.href}>Open</A></div></section>
        : <section className="next"><Ring v={1} size={96} /><div><h2>The ring’s closed.</h2><p>Pick something up from Work, or go home on time for once.</p></div></section>}
      <div className="cols"><div>{all.length > 1 && <section><h2>After that</h2><ul className="rows">{all.slice(1).map((r: Row) => <li key={r.key}><A href={r.href}><Ring v={r.v} /><b>{r.title}</b><span className={r.late ? 'late' : ''}>{r.sub}</span></A></li>)}</ul></section>}
        {d.shifts.length > 0 && <section><h2>Your shifts</h2><ul className="rows">{d.shifts.map((s: Row) => <li key={s.id}><A href={`/app/events/${s.id}/checkin`}><Ring v={s.status == 'live' ? .7 : .3} /><b>{s.title}</b><span>{s.job || 'Crew'}, {when(s.starts_at)}</span></A></li>)}</ul></section>}
        {c.can('club.view') && <section><h2>Announcements</h2>{d.posts.map((p: Row) => <article className="post" key={p.id}><h3>{p.title}</h3><p className="pre">{p.body}</p><footer><TeamTag id={p.team} /> {p.by_name}, {date(p.created_at)}</footer></article>)}{!d.posts.length && <Empty>Nothing announced yet.</Empty>}</section>}</div>
        <aside>{d.event && <section><h2>{d.event.status == 'live' ? 'Happening now' : 'Next event'}</h2><A className="evt" href={'/app/events/' + d.event.id}><Ring v={1 - d.event.gaps.length / 8} size={64} /><div><b>{d.event.title}</b><span>{when(d.event.starts_at)}</span><span>{d.event.seats} of {d.event.capacity} seats taken</span>{d.event.gaps.length > 0 && <span>Still missing: {d.event.gaps[0].toLowerCase()}</span>}</div></A></section>}
          {d.meetings.length > 0 && <section><h2>Meetings</h2><ul className="rows small">{d.meetings.map((m: Row) => <li key={m.id}><A href={'/app/work/meetings?meeting=' + m.id}><b>{m.title}</b><span>{when(m.starts_at)}</span></A></li>)}</ul></section>}
          {(d.applications > 0 || d.messages > 0) && <section><h2>Piling up</h2><ul className="rows small">{d.applications > 0 && <li><A href="/app/people/recruiting"><b>{plural(d.applications, 'new application')}</b><span>Nobody has read {d.applications == 1 ? 'it' : 'them'} yet</span></A></li>}{d.messages > 0 && <li><A href="/app/club/outbox"><b>{plural(d.messages, 'message')} to send</b><span>Tickets, interviews, welcomes</span></A></li>}</ul></section>}</aside></div></>
  }}</Load>
}
