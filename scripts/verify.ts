import { loadEnvConfig } from '@next/env'
import { context, highlights, history } from '../lib/catalogue'
import assert from 'node:assert/strict'
loadEnvConfig(process.cwd())
async function verify() {
  const { stores, rate } = await context()
  assert(rate && !rate.stale)
  console.log('NPR per USD:', rate, 'Active stores:', stores.filter((s) => s.active).length)
  const { games, features, stale } = await highlights(stores, rate)
  assert(!stale)
  assert(games.some((g) => g.offers.length > 1))
  console.table(
    games.map((g) => ({
      id: g.id,
      title: g.title,
      stores: g.offers.length,
      price: g.offers[0].price / 100,
      low: g.low === null ? null : g.low / 100,
      steam: g.steam,
    })),
  )
  console.log(
    'Spotlight',
    features.map((g) => g.title),
    await history(features[0].id),
  )
}
verify().catch((e) => {
  console.error(e)
  process.exitCode = 1
})
