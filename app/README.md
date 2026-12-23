# HWI SIST club app

The public site, event registration, tickets, recruiting and the crew workspace, in one server.

| Do this | Command (in `app/`) |
|---|---|
| Try it with made-up data | `pnpm build && pnpm demo`, then http://localhost:8124/app |
| Run it on one computer | `pnpm build && pnpm start`, then http://localhost:8125/app. The first run prints a setup key for the first account (president or vice president). |
| Test the backend | `pnpm test` |
| Check types | `pnpm check` |

- `server/schema.sql` database, `server/app.ts` every rule and permission, `web/src/` pages, `../prototype/` public story (`/`), home page (`/home`), team page and logo files. New visitors get the story; after that `/` opens the home page, and `/?story` replays it.
- Data lives in `data/` (never commit it). Stop the server before copying that folder as a backup. Only one server may use a data folder at a time.
- Settings: `PORT`, `HOST`, `DATA_DIR`, `SITE_URL` (the public https address, used in ticket and invitation links).

## Production: Cloudflare Workers + Neon

Live at https://hwi-sist.saicharan312008.workers.dev (Worker `hwi-sist`, Neon project `hwi-sist` in Singapore).

- **Publish a change:** `pnpm build && pnpm exec wrangler deploy`.
- **Crew names:** only names listed in `public-names.json` are published, for example `["Name One", "Name Two"]`, spelled as in `../prototype/team-data.js`. Then publish.
- **Private files (git-ignored):** `.env.production` has the direct database address for `migrate` and `backup`. `.env.secrets` has the setup key and the Turnstile secret.
- **Who can do what:** president and vice president always have full control. Executives have everything except deleting for good, and can't decide their own money requests. Every other role is set in Club, Settings. The server keeps two limits: someone must always be able to sign in as president or vice president, and the history log can't be edited.
- **First account:** open `/app`, use the setup key and pick president or vice president. Then `pnpm exec wrangler secret delete SETUP_KEY`.
- **Database changes:** `node --env-file=.env.production server/migrate.ts`. It only adds new tables and columns. Run it **before** publishing a version that needs them.
- **New address:** change `SITE_URL` in `wrangler.jsonc`, add the address to the Turnstile widget, then publish.

Every request makes its own database client. Cloudflare Hyperdrive (`hwi-sist-db`) shares about 10 real connections between them, with query caching off. Without it, 200 people registering at once ran the free Neon server out of memory. Free plan: 100,000 database queries a day.

**Backup:** with Docker running, `node --env-file=.env.production backup.mjs` saves `backups/*.dump`. It holds personal details, so keep it private. Neon's free plan only keeps 6 hours of history, so do this weekly and after every event.
**Restore** into an empty database: `docker run --rm -v ./backups:/b postgres:17-alpine pg_restore --no-owner -d "$DATABASE_URL" /b/FILE.dump`

**Email** goes out from the club's own Gmail through a small Google script (`mail/Code.gs`), because mail services put a free Gmail address in spam unless you own a domain. A free Gmail account can send to 100 people a day; the rest wait in the Outbox until the next day.
1. Signed in as the club's Gmail, open https://script.google.com, make a new project and paste in `mail/Code.gs`.
2. Project Settings, Script properties: add `KEY` with a long random value.
3. Deploy, New deployment, Web app. Execute as: Me. Who has access: Anyone. Allow it to send email, then copy the web app address.
4. In `app/`: `pnpm exec wrangler secret put MAIL_URL` (the address) and `pnpm exec wrangler secret put MAIL_KEY` (the same random value).

New messages then send themselves right away, and an hourly run picks up anything left. Messages written before email was on stay in the Outbox. To stop sending, delete the two secrets. The privacy page shows `CONTACT` from `wrangler.jsonc`; publishing stops with a message if it's missing.

**Passwords:** Workers Free allows 10 ms of CPU per request, too little for a proper password hash. The browser does 600,000 rounds of PBKDF2 and sends only the result, which is salted and hashed again here. The email is part of the browser's step, so changing someone's email means sending them a new password link.

**Tests on real Postgres:** set `TEST_DATABASE_URL` to an empty, migrated, throwaway database, then `pnpm test`.

## Still open
- Check-in with real phones at the real venue.
- Processing time: Workers Free allows 10 ms per request. Most pages use 3 to 9 ms, Today about 14 ms, and registrations about 12 ms in a rush. Nothing was cut off in testing. If error 1102 ever shows, the paid plan is $5 a month.
- Details of students and applicants are kept until someone asks. To remove a person: delete their registration or application, then their messages in the Outbox.
