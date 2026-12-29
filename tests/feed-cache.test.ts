import test from 'node:test'
import assert from 'node:assert/strict'
import { feedCache } from '../lib/feed-cache'

test('public feed reads share work and evict old entries at capacity', async () => {
  const cache = feedCache(2, 30_000)
  let calls = 0
  const load = async () => {
    calls++
    return { checked: new Date().toISOString(), stale: false }
  }
  await Promise.all([cache('one', load), cache('one', load)])
  await cache('one', load)
  assert.equal(calls, 1)
  await cache('two', load)
  await cache('three', load)
  await cache('one', load)
  assert.equal(calls, 4)
})

test('stale, expired and failed loads never suppress a fresh retry', async () => {
  const cache = feedCache(1, 30_000)
  const checked = new Date().toISOString()
  await cache('one', async () => ({ checked, stale: true }))
  await cache('one', async () => ({
    checked: new Date(Date.now() - 31_000).toISOString(),
    stale: false,
  }))
  await assert.rejects(
    cache('one', async () => {
      throw Error('unavailable')
    }),
    /unavailable/,
  )
  const fresh = { checked, stale: false }
  assert.equal(await cache('one', async () => fresh), fresh)
})
