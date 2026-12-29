import EmbeddedPostgres from 'embedded-postgres'
import { existsSync, writeFileSync } from 'node:fs'
import { randomBytes } from 'node:crypto'
import { resolve } from 'node:path'
import { loadEnvConfig } from '@next/env'

async function start() {
  loadEnvConfig(process.cwd())
  const port = 55438
  const prefix = 'postgresql://gameprice:'
  const suffix = `@127.0.0.1:${port}/postgres`
  if (!process.env.DATABASE_URL) {
    process.env.DATABASE_URL = `${prefix}${randomBytes(24).toString('hex')}${suffix}`
    writeFileSync(
      '.env.local',
      `DATABASE_URL=${process.env.DATABASE_URL}\nSITE_URL=http://localhost:3000\n`,
      { flag: 'wx', mode: 0o600 },
    )
  }
  const url = process.env.DATABASE_URL
  if (!url.startsWith(prefix) || !url.endsWith(suffix))
    throw Error('External DATABASE_URL configured; skip db:local')
  const databaseDir = resolve('.pgdata')
  const db = new EmbeddedPostgres({
    databaseDir,
    port,
    user: 'gameprice',
    password: new URL(url).password,
    persistent: true,
    autoRehydrateSymlinks: true,
    authMethod: 'scram-sha-256',
    postgresFlags: ['-h', '127.0.0.1'],
    initdbFlags: ['--encoding=UTF8', '--locale=C'],
  })
  if (!existsSync(resolve(databaseDir, 'PG_VERSION'))) await db.initialise()
  await db.start()
  console.log('Local PostgreSQL ready on', port)
}
start().catch((e) => {
  console.error(e)
  process.exitCode = 1
})
