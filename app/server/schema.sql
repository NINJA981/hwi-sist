create table if not exists settings(key text primary key, value jsonb not null);
create table if not exists teams(id text primary key, name text not null, color text not null, ink text not null default '#ffffff', active boolean not null default true, pos int not null default 0);
create table if not exists roles(id text primary key, name text not null, rank int not null, all_teams boolean not null default false, caps jsonb not null default '[]');
create table if not exists users(
  id serial primary key, name text not null, email text not null, role text not null references roles(id), team text references teams(id),
  title text not null default '', pass text, active boolean not null default true, term text not null default '', bio text not null default '',
  link text not null default '', publish boolean not null default false, created_at timestamptz not null default now());
create unique index if not exists users_email on users(lower(email));
alter table users add column if not exists late text not null default '', add column if not exists ask text not null default '', add column if not exists welcomed_at timestamptz;
-- v is a random name for the picture, so its address can't be guessed. The picture is a small JPEG in base64.
create table if not exists photos(user_id int primary key references users(id) on delete cascade, v text not null unique, data text not null);
create table if not exists sessions(token text primary key, user_id int not null references users(id) on delete cascade, expires_at timestamptz not null);
create table if not exists invites(token text primary key, user_id int not null references users(id) on delete cascade, expires_at timestamptz not null);
-- who made the link, so their links stop working when they leave or change role
alter table invites add column if not exists made_by int references users(id) on delete cascade;

create table if not exists events(
  id serial primary key, slug text not null unique, title text not null, summary text not null default '', about text not null default '', pitch text not null default '',
  status text not null default 'draft' check(status in('draft','proposed','approved','open','live','done','cancelled')),
  team text references teams(id), lead_id int references users(id), created_by int references users(id),
  starts_at timestamptz, ends_at timestamptz, place text not null default '', capacity int not null default 0 check(capacity>=0),
  team_min int not null default 1 check(team_min>=1), team_max int not null default 1, opens_at timestamptz, closes_at timestamptz,
  questions jsonb not null default '[]', learned text not null default '', created_at timestamptz not null default now(), check(team_max>=team_min));
create table if not exists event_crew(event_id int not null references events(id) on delete cascade, user_id int not null references users(id) on delete cascade, job text not null default '', primary key(event_id,user_id));
-- one entry is one registration: a single person, or a whole team that gets in or waits together
create table if not exists entries(
  id serial primary key, event_id int not null references events(id), team_name text not null default '', status text not null check(status in('confirmed','waitlisted','cancelled')),
  size int not null check(size>0), answers jsonb not null default '{}', idem text not null, created_at timestamptz not null default now(), unique(event_id,idem));
create table if not exists attendees(
  id serial primary key, entry_id int not null references entries(id), event_id int not null references events(id), name text not null, email text not null,
  code text not null unique, active boolean not null default true, checked_in_at timestamptz, checked_in_by int references users(id));
create unique index if not exists one_seat_each on attendees(event_id,lower(email)) where active;
create table if not exists desk(id serial primary key, event_id int not null references events(id), kind text not null check(kind in('help','incident')), body text not null, place text not null default '', status text not null default 'open' check(status in('open','closed')), created_by int references users(id), created_at timestamptz not null default now(), closed_at timestamptz);
create table if not exists feedback(attendee_id int primary key references attendees(id), event_id int not null references events(id), rating int not null check(rating between 1 and 5), good text not null default '', better text not null default '', created_at timestamptz not null default now());
create table if not exists certificates(code text primary key, attendee_id int not null unique references attendees(id), event_id int not null references events(id), name text not null, issued_by int references users(id), issued_at timestamptz not null default now(), revoked boolean not null default false);

create table if not exists meetings(id serial primary key, title text not null, starts_at timestamptz not null, place text not null default '', team text references teams(id), agenda text not null default '', minutes text not null default '', present jsonb not null default '[]', created_by int references users(id), created_at timestamptz not null default now());
create table if not exists tasks(
  id serial primary key, title text not null, notes text not null default '', status text not null default 'todo' check(status in('todo','doing','review','done')),
  priority text not null default 'normal' check(priority in('low','normal','high')), team text references teams(id), assignee int references users(id), due text,
  checks jsonb not null default '[]', event_id int references events(id), meeting_id int references meetings(id) on delete set null, created_by int references users(id), created_at timestamptz not null default now(), done_at timestamptz);
create table if not exists comments(id serial primary key, kind text not null, ref int not null, user_id int not null references users(id), body text not null, created_at timestamptz not null default now());
create table if not exists posts(id serial primary key, title text not null, body text not null default '', team text references teams(id), pinned boolean not null default false, created_by int references users(id), created_at timestamptz not null default now());

create table if not exists applicants(
  id serial primary key, name text not null, email text not null, year text not null default '', course text not null default '', first_team text not null references teams(id), second_team text references teams(id),
  answers jsonb not null default '{}', stage text not null default 'new' check(stage in('new','shortlisted','interview','proposed','selected','rejected','withdrawn')),
  interview_at timestamptz, interview_place text not null default '', interviewer int references users(id), offer_team text references teams(id), offer_title text not null default '', proposed_by int references users(id), created_at timestamptz not null default now());
create unique index if not exists one_application on applicants(lower(email)) where stage not in('rejected','withdrawn');
create table if not exists reviews(applicant_id int not null references applicants(id) on delete cascade, user_id int not null references users(id), scores jsonb not null default '{}', note text not null default '', updated_at timestamptz not null default now(), primary key(applicant_id,user_id));

create table if not exists money(
  id serial primary key, kind text not null check(kind in('budget','expense')), title text not null, amount int not null check(amount>0), note text not null default '', receipt text not null default '',
  team text references teams(id), event_id int references events(id), status text not null default 'pending' check(status in('pending','approved','rejected','paid')),
  created_by int references users(id), decided_by int references users(id), decision text not null default '', created_at timestamptz not null default now());
create table if not exists sponsors(id serial primary key, name text not null, contact text not null default '', stage text not null default 'idea' check(stage in('idea','contacted','talking','agreed','received','declined')), amount int not null default 0 check(amount>=0), next_step text not null default '', note text not null default '', owner int references users(id), created_by int references users(id), created_at timestamptz not null default now());
create table if not exists library(id serial primary key, title text not null, url text not null, kind text not null default 'Guide', team text references teams(id), note text not null default '', created_by int references users(id), created_at timestamptz not null default now());
create table if not exists handover(id serial primary key, title text not null, term text not null, team text references teams(id), does text not null default '', lives text not null default '', unfinished text not null default '', created_by int references users(id), created_at timestamptz not null default now());
create table if not exists outbox(id serial primary key, name text not null, email text not null, subject text not null, body text not null, kind text not null, status text not null default 'waiting' check(status in('waiting','sent')), created_at timestamptz not null default now(), sent_at timestamptz);
alter table outbox add column if not exists claimed_at timestamptz, add column if not exists tries int not null default 0;
create table if not exists history(id serial primary key, user_id int references users(id), action text not null, kind text not null, ref int, created_at timestamptz not null default now());
create index if not exists hist on history(id desc);
create index if not exists ent on entries(event_id,status,id);
create table if not exists limits(key text primary key, n int not null, until timestamptz not null);
create index if not exists sess_user on sessions(user_id);
create index if not exists att_entry on attendees(entry_id);
create index if not exists att_event on attendees(event_id);
create index if not exists task_who on tasks(assignee) where status<>'done';

-- days: a multi-day event lists each day [{label,starts_at,ends_at,place}]; starts_at and ends_at then span all of them.
-- page: how the public page looks, set by the crew {tone,cover,hide,intro,done,blocks:[{type,title,body,items}]}
alter table events add column if not exists days jsonb not null default '[]', add column if not exists page jsonb not null default '{}';
-- answers to the questions asked of each person in a team, as opposed to the team as a whole
alter table attendees add column if not exists answers jsonb not null default '{}';
-- before: how many days before the event a checklist task is due (negative is after it). Due dates follow the event when it moves.
alter table tasks add column if not exists before int;
-- one row per person per day they came; day is the index in events.days, 0 for a one-day event
create table if not exists visits(attendee_id int not null references attendees(id) on delete cascade, event_id int not null references events(id), day int not null default 0, at timestamptz not null default now(), by int references users(id), primary key(attendee_id,day));
create index if not exists visit_event on visits(event_id,day);
insert into visits(attendee_id,event_id,day,at,by) select id,event_id,0,checked_in_at,checked_in_by from attendees where checked_in_at is not null on conflict do nothing;

-- a meeting just for the club's leads (department leads and up), rather than one team or the whole club
alter table meetings add column if not exists leads boolean not null default false;

-- a person's LinkedIn, GitHub and Instagram, alongside the one other link they already had
alter table users add column if not exists socials jsonb not null default '{}';

-- certificates come in kinds (participant, winner, crew, guest), can go to someone who isn't an attendee, and can be emailed
alter table certificates add column if not exists kind text not null default 'participant';
alter table certificates add column if not exists note text not null default '';
alter table certificates add column if not exists user_id int references users(id) on delete set null;
alter table certificates add column if not exists email text not null default '';
alter table certificates add column if not exists mailed_at timestamptz;
alter table certificates alter column attendee_id drop not null;
alter table certificates drop constraint if exists certificates_attendee_id_key;
create unique index if not exists cert_attendee_kind on certificates(attendee_id, kind) where attendee_id is not null;
create unique index if not exists cert_crew on certificates(event_id, user_id, kind) where user_id is not null;
create index if not exists cert_event on certificates(event_id);
-- an event's own certificate design: only what differs from the club's design
alter table events add column if not exists cert jsonb not null default '{}';
-- pictures for certificates (logos, signatures, backgrounds), public because certificates are
create table if not exists images(v text primary key, data text not null, type text not null, created_by int references users(id) on delete set null, created_at timestamptz not null default now());

-- who a meeting is for, when it's picked person by person or by role; empty means the team (or leads) rule decides
alter table meetings add column if not exists invited jsonb not null default '[]';

-- write to everyone with a seat the day before. It's off until the crew turns it on, because every message counts toward the daily email limit
alter table events add column if not exists remind boolean not null default false, add column if not exists reminded_at timestamptz;

-- Content Desk: one row is one post, for one or more platforms. Pictures and videos stay in Google Drive; only their link is kept here.
-- before works like a checklist task's: days before the event (negative is after it), so the date follows the event. Null once someone picks a date by hand.
create table if not exists content(
  id serial primary key, title text not null, event_id int references events(id) on delete set null, stage text not null default 'idea' check(stage in('idea','draft','review','approved','posted')),
  owner int references users(id) on delete set null, post_at timestamptz, before int, clock text not null default '18:00', platforms jsonb not null default '[]', captions jsonb not null default '{}', links jsonb not null default '{}',
  brief text not null default '', drive text not null default '', approved_by int references users(id) on delete set null, posted_at timestamptz, created_by int references users(id) on delete set null, created_at timestamptz not null default now());
create index if not exists content_event on content(event_id);

-- the day itself. live: what the crew controls from the Live tab {agenda,notices,notice,scene,rotate,look,slides,timer,demo,wifi,help,help_topics,help_intro,help_place,submits,submit_by,submit_from,submit_edit,submit_note,fields}. Missing keys mean the defaults in day.ts.
-- judging: {criteria:[{name,weight}],open}. revealed: how many winners the public can see, counted from the last place up.
alter table events add column if not exists live jsonb not null default '{}', add column if not exists judging jsonb not null default '{}', add column if not exists revealed int not null default 0;
-- help asked for from someone's own ticket, and who went to them
alter table desk add column if not exists attendee_id int references attendees(id) on delete set null, add column if not exists taken_by int references users(id) on delete set null;

-- what a team built. publish is the team's yes to being shown, shown is the crew's. award_pos 1 is first place.
create table if not exists projects(
  id serial primary key, event_id int not null references events(id) on delete cascade, entry_id int not null unique references entries(id) on delete cascade,
  title text not null, line text not null default '', about text not null default '', demo text not null default '', repo text not null default '', video text not null default '', drive text not null default '',
  tags jsonb not null default '[]', looking text not null default '', contact text not null default '', publish boolean not null default false, shown boolean not null default false,
  award text not null default '', award_pos int, created_at timestamptz not null default now(), updated_at timestamptz not null default now());
create index if not exists project_event on projects(event_id);
-- judges needn't be crew: each gets a private link
create table if not exists judges(id serial primary key, event_id int not null references events(id) on delete cascade, name text not null, code text not null unique, created_at timestamptz not null default now());
create table if not exists scores(judge_id int not null references judges(id) on delete cascade, project_id int not null references projects(id) on delete cascade, scores jsonb not null default '[]', note text not null default '', skip boolean not null default false, updated_at timestamptz not null default now(), primary key(judge_id,project_id));

-- people looking for a team, or a team looking for people. The email is never shown: messages go through the site. ok: they opened the link we sent.
create table if not exists seekers(
  id serial primary key, event_id int not null references events(id) on delete cascade, kind text not null check(kind in('person','team')), name text not null, email text not null, skills jsonb not null default '[]', needs jsonb not null default '[]',
  about text not null default '', code text not null unique, ok boolean not null default false, hellos int not null default 0, created_at timestamptz not null default now());
create unique index if not exists seeker_once on seekers(event_id,lower(email));

-- private links to someone's own HWI page, sent to their email. Only a fingerprint of the link is kept.
create table if not exists passes(token text primary key, email text not null, created_at timestamptz not null default now(), expires_at timestamptz not null);
create index if not exists att_email on attendees(lower(email));

-- the crew's vote on an event idea. Anonymous for real: voted says who has had their turn, polls only has totals, and nothing joins the two or records an order.
-- voted is emptied when voting ends.
create table if not exists polls(event_id int primary key references events(id) on delete cascade, yes int not null default 0, no int not null default 0, closed boolean not null default false);
create table if not exists voted(event_id int not null references events(id) on delete cascade, user_id int not null references users(id) on delete cascade, primary key(event_id,user_id));

-- meals and swag, collected with the ticket. ask: a question from the form whose answer shows when someone's scanned (veg, T-shirt size).
create table if not exists items(id serial primary key, event_id int not null references events(id) on delete cascade, name text not null, kind text not null default 'meal' check(kind in('meal','swag')), each int not null default 1 check(each>0), stock int, ask text not null default '', closed boolean not null default false, created_at timestamptz not null default now());
create index if not exists item_event on items(event_id);
create table if not exists taken(item_id int not null references items(id) on delete cascade, attendee_id int not null references attendees(id) on delete cascade, nth int not null, at timestamptz not null default now(), by int references users(id) on delete set null, primary key(item_id,attendee_id,nth));
create index if not exists taken_by on taken(attendee_id);

-- every team lead can use the Outbox. The marker makes this happen once, so unticking it in Settings later sticks.
with once as (insert into settings values('leads_outbox','true') on conflict do nothing returning key)
update roles set caps=caps||'["outbox.send"]'::jsonb where rank=3 and not caps @> '["outbox.send"]' and exists(select 1 from once);

-- an event's tasks wait on the event until it's approved. checklist: whether the club checklist joins it then. approval: a task the approval itself depends on.
alter table events add column if not exists checklist boolean not null default true;
alter table tasks add column if not exists approval boolean not null default false;
-- registration settings the crew can change: waiting list, who can sign up, wording, emails. Missing keys mean the defaults in letters.ts and app.ts.
alter table events add column if not exists reg jsonb not null default '{}';
alter table attendees add column if not exists phone text not null default '';
-- the Outbox: a message can wait for a set time before it goes
alter table outbox add column if not exists send_at timestamptz;
-- once: events that already went ahead, or already have checklist tasks (some may have been removed on purpose), don't get the checklist again, and the two tasks approval has always needed are marked as such
with once as (insert into settings values('approval_tasks','true') on conflict do nothing returning key),
 ev as (update events set checklist=false where (status not in('draft','proposed') or exists(select 1 from tasks t where t.event_id=events.id and t.before is not null)) and exists(select 1 from once)),
 tk as (update tasks set approval=true where before is not null and lower(title) in('write the event proposal','get permission from the college') and exists(select 1 from once))
update settings set value=(select jsonb_agg(case when lower(i->>'title') in('write the event proposal','get permission from the college') then i||'{"approval":true}'::jsonb else i end order by n) from jsonb_array_elements(value) with ordinality x(i,n))
 where key='checklist' and jsonb_typeof(value)='array' and value<>'[]'::jsonb and exists(select 1 from once);
