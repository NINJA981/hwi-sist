// Creates the tables and starting settings. Safe to run again. Reads DATABASE_URL from the environment.
import { readFileSync } from 'node:fs'
import { seed } from './db.ts'
import { connect } from './db-pg.ts'
const url = process.env.DATABASE_URL
if (!url) { console.error('Set DATABASE_URL first.'); process.exit(1) }
const db = connect(url)
await db.all(readFileSync(new URL('./schema.sql', import.meta.url), 'utf8'))
await db.tx(seed)
console.log('Database is ready.')
await db.close()
