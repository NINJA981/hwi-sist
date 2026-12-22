// Postgres running inside this process. For development and trying things out.
import { PGlite } from '@electric-sql/pglite'
import { mkdirSync, readFileSync } from 'node:fs'
import { seed, wrap, type Db } from './db.ts'

export async function openLocal(dir?: string): Promise<Db> {
  if (dir) mkdirSync(dir, { recursive: true })
  const pg = new PGlite(dir), d = wrap(pg)
  await pg.exec(readFileSync(new URL('./schema.sql', import.meta.url), 'utf8'))
  await seed(d)
  return { ...d, tx: f => pg.transaction(t => f(wrap(t))) as any, close: () => pg.close() }
}
