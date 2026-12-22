// Real Postgres. In production every request makes its own client, and Cloudflare Hyperdrive behind it shares
// a few real connections between all of them, so a whole hall registering at once can't swamp the database.
import { AsyncLocalStorage } from 'node:async_hooks'
import pg from 'pg'
import { wrap, type Db } from './db.ts'

// A small database can run out of memory or connections when a whole hall registers at once. Postgres has then
// undone the work and said so (codes 53xxx), so waiting a moment and trying again is safe.
async function patient<T>(f: () => Promise<T>): Promise<T> {
  for (let n = 0; ; n++) try { return await f() } catch (e) {
    if (n == 5 || !String((e as { code?: string }).code).startsWith('53')) throw e
    await new Promise(r => setTimeout(r, 200 * 2 ** n * (.5 + Math.random())))
  }
}

export function connect(url: string): Db {
  let open: Promise<pg.Client> | undefined
  const start = async () => { const c = new pg.Client({ connectionString: url }); c.on('error', () => {}); await c.connect(); return c }
  const client = () => open ??= start().catch(e => { open = undefined; throw e })
  const q = wrap({ query: (sql, p) => patient(async () => (await client()).query(sql, p)) })
  return {
    ...q,
    tx: f => patient(async () => {
      const c = await client()
      try { await c.query('begin'); const r = await f(wrap(c)); await c.query('commit'); return r } catch (e) { await c.query('rollback').catch(() => {}); throw e }
    }),
    close: async () => { if (open) await open.then(c => c.end(), () => {}) },
  }
}

const here = new AsyncLocalStorage<Db>(), now = () => here.getStore()!
/** The app is built once; this hands each request its own connection. */
export const db: Db = { all: (s, p) => now().all(s, p), one: (s, p) => now().one(s, p), tx: f => now().tx(f), close: () => now().close() }
export async function withDb<T>(url: string, f: () => Promise<T>, later: (p: Promise<unknown>) => void): Promise<T> {
  const d = connect(url)
  try { return await here.run(d, f) } finally { later(d.close()) }
}
