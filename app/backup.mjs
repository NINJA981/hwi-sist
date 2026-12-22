// Saves the whole database to backups/. The file holds people's details: keep it private.
import { spawnSync } from 'node:child_process'
import { mkdirSync, renameSync, statSync } from 'node:fs'
import { resolve } from 'node:path'
if (!process.env.DATABASE_URL) { console.error('Set DATABASE_URL first.'); process.exit(1) }
mkdirSync('backups', { recursive: true })
const f = `hwi-${new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-')}.dump`
const net = process.env.DOCKER_NETWORK ? ['--network', process.env.DOCKER_NETWORK] : []
const r = spawnSync('docker', ['run', '--rm', ...net, '-e', 'DATABASE_URL', '-v', `${resolve('backups')}:/out`, 'postgres:17-alpine', 'sh', '-c', `pg_dump --format=custom --no-owner --no-acl -f /out/${f}.part "$DATABASE_URL"`], { stdio: 'inherit' })
if (r.status !== 0) { console.error('The backup failed.'); process.exit(1) }
renameSync(`backups/${f}.part`, `backups/${f}`)
console.log(`Saved backups/${f} (${statSync(`backups/${f}`).size} bytes)`)
