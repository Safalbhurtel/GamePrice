import { cookies } from 'next/headers'
import { createHash, randomBytes } from 'node:crypto'
import { database } from './db'
import type { Library } from './model'
import { consume } from './source'

const digest = (value: string) => createHash('sha256').update(value).digest('hex')
export async function owner(create = false) {
  const jar = await cookies()
  const token = jar.get('gp_session')?.value
  if (token && /^[a-f0-9]{64}$/.test(token)) {
    const id = digest(token)
    if ((await database().query('select 1 from sessions where id=$1 and expires>now()', [id])).rowCount)
      return id
  }
  if (!create) return null
  if (!(await consume('new sessions', 120, 60))) throw Error('Too many new sessions')
  const raw = randomBytes(32).toString('hex')
  const id = digest(raw)
  await database().query(`insert into sessions values($1,now()+interval '365 days')`, [id])
  jar.set('gp_session', raw, {
    sameSite: 'lax',
    path: '/',
    maxAge: 31536000,
    httpOnly: true,
    secure: process.env.SITE_URL?.startsWith('https:'),
  })
  return id
}
export async function library(id: string | null): Promise<Library> {
  if (!id) return { wishlist: [], alerts: [] }
  const db = database()
  const [saved, alerts] = await Promise.all([
    db.query('select game from wishlist where owner=$1 order by created desc', [id]),
    db.query(
      'select game,currency,target,fired,matched from alerts where owner=$1 order by created desc',
      [id],
    ),
  ])
  return {
    wishlist: saved.rows.map((r) => r.game),
    alerts: alerts.rows.map((r) => ({ ...r, fired: r.fired?.toISOString() ?? null })),
  }
}
