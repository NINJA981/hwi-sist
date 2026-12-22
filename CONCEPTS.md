# HWI concept: "The Record"

Status: PROPOSED, not approved. Built on storyline 1 ("Your first ship"), my recommendation.

## Idea
Every engineering student keeps a lab record of experiments someone else designed.
HWI gives you the record you write yourself.
Assumption to confirm: Sathyabama students keep lab record books.

## Storyline (home page, in order)
| Beat | Line (draft) | What happens |
|---|---|---|
| Blank | "Experiment 1: build something that didn't exist this morning." | An open page, Result left empty |
| Doubt | "You don't need to be good yet." | What a first hackathon is actually like |
| Aim | The next event | Date, team size, register |
| Procedure | Team, build, break, fix, show | The event day, step by step |
| Result | What people made | Real projects only; empty until they exist |
| Signature | "Certified: you shipped." | Personal pass and certificate |

## Student journey
Watching -> joined -> built -> showed -> helps run it. Each event adds one entry to the personal record.

## Design line
- Public side: the record book. White page, blue rules, red margin, ink blue, violet stamp. Printed-form headings, clean sans body. Handwriting only when a real member wrote it.
- Member side: the register. Same ink and rules, dense and quiet, no decoration.
- Signature interaction: registering fills in your name and stamps the page.
- Motion: stamp and page advance only. Reduced-motion shows the final state.
- Mobile: one page per screen, register button in thumb reach.
- Accessibility: real text, contrast checked, rules and texture never behind small type.
- Event pages: each event is an entry with its own cover and theme on the same system.

## Exploration: creative brutalism (user's interest, 2026-12-17)
- A. Stamped Record: the record book with heavy black rules, huge type, one stamp colour.
- B. Open Structure (recommended): the page shows its own construction; grid and beams exposed, unbuilt parts left visibly unbuilt. Suits a new chapter.
- C. Photocopy Wall: campus noticeboard, xeroxed posters, overprint; one poster per event.
- Avoid: pastel cards with hard drop shadows (stock "neo-brutalism"). Member side stays quiet.

## Risks
- Reads as coursework. Test with students who have never attended a hackathon.
- Stamps turn into a points game. One stamp per real thing done.
- Paper styling turns into costume. Keep the structure, go light on texture.

## Build line
1. Approve the story.
2. Throwaway prototypes: three looks for the same home and event page (The Record plus two others). Test on 5 students.
3. Choose; write and approve the design doc.
4. Release 1: events, team registration, personal pass, certificates.
5. Release 2: check-in, then member workspace.
6. Before any real event: browser tests, load test, backups.

Stack (from the handover, limits to be re-verified): React, Vite, Hono, Neon Postgres, Drizzle, Better Auth, Cloudflare Workers.

---
# Storyline candidates, 2026-12-22 (none approved)
1. First Departure (recommended): a new railway line opens at Sathyabama. Events are departures, registration is a ticket, check-in is the gate, the workspace is the control room.
2. Kolam: a grid of dots, one unbroken line. Each member is a dot; each event draws its own pattern.
3. The Record: the lab record you write yourself (above).
4. The Bare Wall: an empty noticeboard that fills as the club does things.
5. First Broadcast: a new station tuning from static to a clear signal.
6. One Night: scroll is the clock of a single hackathon. Closest to DevSoc's dusk-to-dawn, so the weakest on originality.

## DevSoc findings (rendered at 1280x720, desktop only)
- One building, one night (dusk to dawn), one tube of light carried through every scene; the last scene returns to the first.
- About 40 screens of scroll, pinned scenes that crossfade, Lenis smooth scrolling, SVG, no canvas or video elements at load, about 2 MB transferred.
- Avoid: nav text collides with content in several scenes; student names and IDs are public.
