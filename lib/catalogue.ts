import { database, transaction } from './db'
import { storesFeed, lookupFeed, dealsFeed, fx } from './providers'
import { SourceError } from './source'
import type { Game, Store, Rate, DailyPrice } from './model'
import { priceMs, priceSeconds } from './timing'
import { feedCache } from './feed-cache'

const storeCache = feedCache<Awaited<ReturnType<typeof storesFeed>>>(1, 86_400_000)
const dealsCache = feedCache<Awaited<ReturnType<typeof dealsFeed>>>(96, priceMs)

export function directory() {
  return storeCache('stores', loadDirectory)
}
async function loadDirectory() {
  const r = await storesFeed()
  await database().query(
    `insert into stores select * from jsonb_to_recordset($1) as s(id int,name text,icon text,active boolean) order by id
    on conflict(id) do update set name=excluded.name,icon=excluded.icon,active=excluded.active
    where (stores.name,stores.icon,stores.active) is distinct from (excluded.name,excluded.icon,excluded.active)`,
    [JSON.stringify(r.data)],
  )
  return r
}

export function browse(params: Record<string, string>, stores: Store[]) {
  const key = JSON.stringify([params, stores.filter((s) => s.active).map((s) => s.id)])
  return dealsCache(key, () => loadPage(params, stores))
}
async function loadPage(params: Record<string, string>, stores: Store[]) {
  const r = await dealsFeed(params, stores)
  await database().query(
    `insert into games(id,title,thumb,steam,year,score,critic,reviews)
    select * from jsonb_to_recordset($1) as g(id int,title text,thumb text,steam int,year int,score int,critic int,reviews int) order by id
    on conflict(id) do update set year=excluded.year,score=excluded.score,critic=excluded.critic,reviews=excluded.reviews
    where (games.year,games.score,games.critic,games.reviews) is distinct from (excluded.year,excluded.score,excluded.critic,excluded.reviews)`,
    [JSON.stringify(r.data)],
  )
  return r
}

async function saveSnapshots(games: Game[]) {
  if (!games.length) return
  await transaction(async (db) => {
    // Lock games in ID order. Only replace offers for rows that won the timestamp check.
    const { rows } = await db.query<{ id: number }>(
      `insert into games(id,title,thumb,steam,low,low_at,checked)
         select * from jsonb_to_recordset($1) as x(id int,title text,thumb text,steam int,low int,"lowAt" timestamptz,checked timestamptz) order by id
         on conflict(id) do update set title=excluded.title,thumb=excluded.thumb,steam=excluded.steam,low=excluded.low,low_at=excluded.low_at,checked=excluded.checked
        where games.checked is null or games.checked<excluded.checked returning id`,
      [JSON.stringify(games, ['id', 'title', 'thumb', 'steam', 'low', 'lowAt', 'checked'])],
    )
    if (!rows.length) return
    const ids = new Set(rows.map((row) => row.id))
    const changed = games.filter((g) => ids.has(g.id))
    await db.query('delete from offers where game=any($1)', [[...ids]])
    await db.query(
      `insert into offers(game,store,price,retail,deal)
       select * from jsonb_to_recordset($1) as o(game int,store int,price int,retail int,deal text)`,
      [
        JSON.stringify(
          changed.flatMap((g) => g.offers.map((o) => ({ ...o, game: g.id, store: o.store.id }))),
        ),
      ],
    )
    await db.query(
      `insert into history(game,checked,store,price)
       select * from jsonb_to_recordset($1) as h(game int,checked timestamptz,store int,price int)`,
      [
        JSON.stringify(
          changed.map((g) => ({
            game: g.id,
            checked: g.checked,
            store: g.offers[0]?.store.id,
            price: g.offers[0]?.price,
          })),
        ),
      ],
    )
  })
}
export async function evaluateAlerts(ids: number[], rate: Rate | null) {
  await database().query(
    `with best as (select o.game,min(o.price) as price from offers o join games g on g.id=o.game join stores s on s.id=o.store and s.active
    where o.game=any($1) and g.checked>now()-$3*interval '1 second' group by o.game)
    update alerts a set fired=now(),matched=case when currency='USD' then b.price else round(b.price*$2::numeric) end
    from best b where b.game=a.game and a.fired is null and a.target>=case when currency='USD' then b.price else round(b.price*$2::numeric) end`,
    [ids, rate && !rate.stale ? rate.rate : null, priceSeconds],
  )
}
async function savedGames(ids: number[]): Promise<Game[]> {
  const { rows } = await database().query(
    `select g.id,title,thumb,steam,year,score,critic,reviews,low,low_at as "lowAt",checked,
    coalesce((select json_agg(json_build_object('price',price,'retail',retail,'deal',deal,'store',row_to_json(s)) order by price,s.id)
      from offers o join stores s on s.id=o.store where game=g.id and s.active),'[]') offers
    from games g where id=any($1) order by array_position($1,id)`,
    [ids],
  )
  return rows.map((g) => ({
    ...g,
    lowAt: g.lowAt?.toISOString() ?? null,
    checked: g.checked?.toISOString() ?? null,
  }))
}
export async function compare(ids: number[], stores: Store[], rate: Rate | null) {
  if (!ids.length) return { games: [] as Game[], stale: false }
  const old = await savedGames(ids)
  const expired = ids.filter(
    (id) => !old.some((g) => g.id === id && g.checked && Date.parse(g.checked) > Date.now() - priceMs),
  )
  if (expired.length) {
    try {
      const r = await lookupFeed(expired, stores)
      // A delisted game may disappear from a successful batch. Preserve its identity and record the gap.
      if (!r.stale)
        for (const g of old)
          if (expired.includes(g.id) && !r.data.some((v) => v.id === g.id)) {
            r.data.push({ ...g, checked: r.checked, offers: [] })
          }
      await saveSnapshots(r.data)
    } catch (e) {
      if (!(e instanceof SourceError) || !old.length) throw e
    }
  }
  const games = expired.length ? await savedGames(ids) : old
  const stale = games.some((g) => !g.checked || Date.parse(g.checked) <= Date.now() - priceMs)
  for (const g of games)
    if (!g.checked || Date.parse(g.checked) < Date.now() - 3 * 86400000) g.offers = []
  await evaluateAlerts(ids, rate)
  return { games, stale }
}

export const featuredQuery = {
  sortBy: 'ReviewCount',
  desc: '1',
  onSale: '1',
  steamRating: '80',
  pageSize: '60',
}
export const recentQuery = {
  sortBy: 'Recent',
  onSale: '1',
  minimumReviewCount: '1000',
  pageSize: '40',
}
export function onSale(g: Game) {
  const best = g.offers[0]
  return !!best && best.store.active && best.price < best.retail
}

// Rotate the lead on successful feed refreshes, keeping the order stable for cached reads.
export function selectFeatures(games: Game[], recentIds: number[], checked: string) {
  const score = (g: Game) => (g.reviews || 1) * (g.offers[0].retail - g.offers[0].price)
  const ranked = games.filter(onSale).sort((a, b) => score(b) - score(a))
  if (!ranked.length) return []
  const offset = Math.floor(Date.parse(checked) / priceMs) % Math.min(5, ranked.length)
  const lead = ranked.splice(offset, 1)[0]
  const picks = [lead]
  function take(match: (g: Game) => boolean) {
    const i = ranked.findIndex(match)
    if (i >= 0) picks.push(ranked.splice(i, 1)[0])
  }
  // Give recent discounts and current historical lows a place beside the main deal.
  for (const id of recentIds) {
    take((g) => g.id === id)
    if (picks.length > 1) break
  }
  take((g) => g.low === g.offers[0].price)
  return [...picks, ...ranked].slice(0, 12)
}
export async function highlights(stores: Store[], rate: Rate | null) {
  const read = async (query: Record<string, string>) => {
    try {
      return await browse(query, stores)
    } catch (e) {
      if (e instanceof SourceError) return null
      throw e
    }
  }
  const [results, recent] = await Promise.all([read(featuredQuery), read(recentQuery)])
  if (!results && !recent) throw new SourceError('Featured feeds unavailable')
  const withArt = (g: Game) => onSale(g) && g.steam && g.thumb.includes('/apps/')
  const popular = results?.data.filter(withArt) ?? []
  const updated = recent?.data.filter(withArt) ?? []
  // Reserve space for recent sales without exceeding one 25-game comparison request.
  const candidates = [
    ...updated.slice(0, 5),
    ...popular,
    ...updated,
    ...(results?.data ?? []),
    ...(recent?.data ?? []),
  ]
  const ids = [...new Set(candidates.filter(onSale).map((g) => g.id))].slice(0, 25)
  const full = await compare(ids, stores, rate)
  const available = full.games.filter(onSale)
  const fresh = available.filter((g) => g.checked && Date.parse(g.checked) > Date.now() - priceMs)
  const games = fresh.length ? fresh : available
  const art = games.filter(withArt)
  const features = selectFeatures(
    art.length >= 5 ? art : games,
    updated.map((g) => g.id),
    results?.checked ?? recent!.checked,
  )
  return { features, games, stale: !!(results?.stale || recent?.stale || full.stale) }
}
export async function history(id: number): Promise<DailyPrice[]> {
  const { rows } = await database().query(
    `select d.day::text, d.price, d.checked, d.low, d.high, d.checks::int, d.change, s.name
     from daily_prices d left join stores s on s.id=d.store
     where d.game=$1 order by d.day desc limit 365`,
    [id],
  )
  return rows.reverse().map((r) => ({
    ...r,
    checked: r.checked.toISOString(),
  }))
}
export async function context() {
  const [stores, rate] = await Promise.all([directory(), fx()])
  return { stores: stores.data, rate, stale: stores.stale }
}
