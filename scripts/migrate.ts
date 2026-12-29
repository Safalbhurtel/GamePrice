import { loadEnvConfig } from '@next/env'
import { readFileSync, readdirSync } from 'node:fs'
import { transaction } from '../lib/db'
loadEnvConfig(process.cwd())
transaction(async (db) => {
  await db.query('select pg_advisory_xact_lock(7314902)')
  await db.query(
    'create table if not exists migrations (name text primary key, applied_at timestamptz default now())',
  )
  for (const name of readdirSync('migrations')
    .filter((n) => n.endsWith('.sql'))
    .sort()) {
    if ((await db.query('select name from migrations where name=$1', [name])).rowCount) continue
    await db.query(readFileSync('migrations/' + name, 'utf8'))
    await db.query('insert into migrations(name) values ($1)', [name])
    console.log('Applied', name)
  }
}).catch((e) => {
  console.error(e)
  process.exitCode = 1
})
