import { loadEnvConfig } from '@next/env'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { randomUUID } from 'node:crypto'
import { z } from 'zod'
import { Pool } from 'pg'
import { database, transaction } from '../lib/db'
import { consume, source, SourceError } from '../lib/source'
import { context, highlights, history, evaluateAlerts, compare, selectFeatures } from '../lib/catalogue'
import { priceMs, priceSeconds } from '../lib/timing'

loadEnvConfig(process.cwd())
test('database integration against live feeds in a temporary schema', async (t) => {
  const schema = 'gp_test_' + randomUUID().replaceAll('-', '')
  const admin = new Pool({ connectionString: process.env.DATABASE_URL })
  await admin.query(`create schema ${schema}`)
  process.env.PGOPTIONS = '-c search_path=' + schema
  const db = database()
  t.after(async () => {
    await db.end()
    await admin.query(`drop schema ${schema} cascade`)
    await admin.end()
  })
  assert.equal((await db.query('select current_schema()')).rows[0].current_schema, schema)
  for (const file of readdirSync('migrations')
    .filter((x) => x.endsWith('.sql'))
    .sort())
    await db.query(readFileSync('migrations/' + file, 'utf8'))
  // Reuse the real local API cache when available to avoid unnecessary calls.
  await db.query(
    "insert into api_cache select * from public.api_cache where fetched>now()-$1*interval '1 second'",
    [priceSeconds],
  )
  const { stores, rate } = await context()
  assert(rate && !rate.stale)
  const result = await highlights(stores, rate)
  const g = result.games.find((g) => g.offers[0].price > 0)!
  await t.test('fresh promotions replace withdrawn offers and rotate the opening deal', () => {
    const { games } = result
    const checked = g.checked!
    const first = selectFeatures(games, [], checked)
    assert(first.length >= 5)
    const next = selectFeatures(games, [], new Date(Date.parse(checked) + priceMs).toISOString())
    assert.notEqual(next[0].id, first[0].id)
    const [withdrawn, ended, inactive] = first
    const recent = first.at(-1)!
    const replaced = selectFeatures(
      games.map((game) => {
        const best = game.offers[0]
        if (game.id === withdrawn.id) return { ...game, offers: [] }
        if (game.id === ended.id) return { ...game, offers: [{ ...best, price: best.retail }] }
        if (game.id === inactive.id)
          return { ...game, offers: [{ ...best, store: { ...best.store, active: false } }] }
        return game
      }),
      [recent.id],
      checked,
    )
    for (const game of [withdrawn, ended, inactive]) assert(!replaced.some((p) => p.id === game.id))
    assert.equal(replaced.length, Math.min(games.length - 3, first.length))
    assert(replaced.slice(0, 2).some((game) => game.id === recent.id))
    assert.equal(new Set(replaced.map((game) => game.id)).size, replaced.length)
  })
  await t.test('a repeated read never invents a second price point', async () => {
    await highlights(stores, rate)
    const points = await history(g.id)
    assert.equal(points.length, 1)
    assert.equal(points[0].price, g.offers[0].price)
    assert.equal(points[0].checks, 1)
  })
  await t.test('sessions, foreign keys and currency-specific alert conditions', async () => {
    await db.query(
      `insert into sessions values('a',now()+interval '1 hour'),('b',now()+interval '1 hour')`,
    )
    await db.query(
      `insert into alerts(owner,game,currency,target) values('a',$1,'USD',$2),('b',$1,'NPR',$3)`,
      [g.id, g.offers[0].price - 1, Math.round(g.offers[0].price * rate.rate)],
    )
    await db.query("update games set checked=now()-$2*interval '1 second' where id=$1", [
      g.id,
      priceSeconds,
    ])
    await evaluateAlerts([g.id], rate)
    assert.equal((await db.query('select * from alerts where fired is not null')).rowCount, 0)
    await db.query('update games set checked=$2 where id=$1', [g.id, g.checked])
    await evaluateAlerts([g.id], { ...rate, stale: true })
    assert.equal((await db.query('select * from alerts where fired is not null')).rowCount, 0)
    await evaluateAlerts([g.id], rate)
    const matches = await db.query('select owner,matched,fired from alerts where fired is not null')
    assert.equal(matches.rowCount, 1)
    assert.equal(matches.rows[0].owner, 'b')
    await evaluateAlerts([g.id], rate)
    assert.deepEqual(
      (await db.query('select owner,matched,fired from alerts where fired is not null')).rows,
      matches.rows,
    )
    await assert.rejects(
      transaction(async (c) => {
        await c.query(`delete from sessions where id='b'`)
        await c.query(`insert into wishlist(owner,game) values('b',$1)`, [g.id])
      }),
      { code: '23503' },
    )
    assert.equal((await db.query('select * from alerts')).rowCount, 2)
  })
  await t.test('rate limiter, outage fallback and maximum age', async () => {
    assert(await consume('local-test', 1, 60))
    assert(!(await consume('local-test', 1, 60)))
    const url = 'https://api.frankfurter.dev/v2/rate/USD/NPR'
    await db.query(
      `insert into limits values('pause:api.frankfurter.dev',1,now()+interval '10 minutes')`,
    )
    await db.query("update api_cache set fetched=now()-interval '1 day' where key=$1", [url])
    const schema = z.object({ rate: z.number() })
    assert.equal((await source(url, schema)).stale, true)
    await db.query("update api_cache set fetched=now()-interval '4 days' where key=$1", [url])
    await assert.rejects(source(url, schema), SourceError)
  })
  await t.test('a fresh lookup adds an observation and updates its daily record', async () => {
    await db.query('update games set checked=null where id=$1', [g.id])
    await db.query('delete from api_cache where key=$1', [
      'https://www.cheapshark.com/api/1.0/games?ids=' + g.id,
    ])
    const fresh = await compare([g.id], stores, rate)
    const next = await history(g.id)
    assert.equal(fresh.stale, false)
    assert.equal(
      next.reduce((sum, p) => sum + p.checks, 0),
      2,
    )
    assert.equal(next.at(-1)?.price, fresh.games[0].offers[0].price)
    assert.equal(next.at(-1)?.checked, fresh.games[0].checked)
  })
  await t.test('daily changes use Nepal midnight and skip unobserved days', async () => {
    // Exercise date boundaries using prices from the real feed only in this disposable schema.
    const other = result.games.find((item) => item.offers[0].price !== g.offers[0].price)!
    const a = g.offers[0],
      b = other.offers[0]
    await db.query('delete from history where game=$1', [g.id])
    await db.query(
      `insert into history(game,checked,store,price)
      values ($1,'2026-01-01 18:14:59+00',$2,$3),($1,'2026-01-01 18:15:00+00',$2,$3),
             ($1,'2026-01-01 18:16:00+00',$4,$5),($1,'2026-01-04 08:00:00+00',$2,$3),
             ($1,'2026-01-05 08:00:00+00',null,null)`,
      [g.id, a.store.id, a.price, b.store.id, b.price],
    )
    const days = await history(g.id)
    assert.deepEqual(
      days.map((p) => p.day),
      ['2026-01-01', '2026-01-02', '2026-01-04', '2026-01-05'],
    )
    assert.deepEqual(
      days.map((p) => p.change),
      [null, b.price - a.price, null, null],
    )
    assert.equal(days[1].checks, 2)
    assert.equal(days[1].low, Math.min(a.price, b.price))
    assert.equal(days[1].high, Math.max(a.price, b.price))
    assert.equal(days[1].name, b.store.name)
    assert.equal(days[3].price, null)
  })
})
