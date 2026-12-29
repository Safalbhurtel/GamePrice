import { loadEnvConfig } from '@next/env'
import { database } from '../lib/db'
import { compare, context, highlights } from '../lib/catalogue'
import { priceMs, priceSeconds } from '../lib/timing'
loadEnvConfig(process.cwd())
async function run() {
  const db = database()
  await db.query('delete from sessions where expires<now()')
  await db.query('delete from limits where expires<now()')
  await db.query("delete from api_cache where fetched<now()-interval '3 days'")
  const { stores, rate } = await context()
  // Keep headroom for interactive searches within the shared provider budget.
  const { rows } = await db.query<{ game: number }>(
    `select w.game from (select game from alerts where fired is null union select game from wishlist) w
     join games g on g.id=w.game where g.checked is null or g.checked<=now()-$1*interval '1 second'
     order by g.checked nulls first,g.id limit 200`,
    [priceSeconds],
  )
  let partial = !rate || rate.stale
  for (let i = 0; i < rows.length; i += 25) {
    const batch = await compare(
      rows.slice(i, i + 25).map((r) => r.game),
      stores,
      rate,
    )
    if (batch.stale) partial = true
  }
  const featured = await highlights(stores, rate)
  // Revisit already compared games once a Nepal day, without discovering new IDs.
  const daily = await db.query<{ id: number }>(
    `select id from games
    where checked < (date_trunc('day',now() at time zone 'Asia/Kathmandu') at time zone 'Asia/Kathmandu')
    and checked <= now()-$1*interval '1 second' order by checked,id limit 25`,
    [priceSeconds],
  )
  const sampled = await compare(
    daily.rows.map((r) => r.id),
    stores,
    rate,
  )
  console.log(
    'Tracked games due:',
    rows.length,
    'Featured offers:',
    featured.games.length,
    'Daily checks:',
    sampled.games.length,
  )
  if (partial || featured.stale || sampled.stale) throw Error('Partial refresh; check sources')
}
async function cycle() {
  const worker = process.argv.includes('--worker')
  try {
    await run()
  } catch (e) {
    console.error(e)
    if (!worker) process.exitCode = 1
  }
  if (worker) setTimeout(cycle, priceMs)
}
void cycle()
