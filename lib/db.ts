import { Pool, type PoolClient } from 'pg'

const globalDB = globalThis as typeof globalThis & { gamePool?: Pool }
export function database() {
  if (!process.env.DATABASE_URL) throw Error('Missing DATABASE_URL')
  return (globalDB.gamePool ??= new Pool({
    connectionString: process.env.DATABASE_URL,
    max: 8,
    connectionTimeoutMillis: 4000,
    statement_timeout: 10000,
    allowExitOnIdle: true,
  }).on('error', (e) => console.error('Idle database connection lost:', e.message)))
}
export async function transaction<T>(work: (client: PoolClient) => Promise<T>) {
  const client = await database().connect()
  try {
    await client.query('begin')
    const result = await work(client)
    await client.query('commit')
    return result
  } catch (e) {
    await client.query('rollback')
    throw e
  } finally {
    client.release()
  }
}
