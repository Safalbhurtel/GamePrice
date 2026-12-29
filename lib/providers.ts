import { z } from 'zod'
import { source } from './source'
import { allowImage } from './images'
import { feedCache } from './feed-cache'
import type { Game, Rate, Store, Offer } from './model'

const api = 'https://www.cheapshark.com/api/1.0/'
const id = z.coerce.number().int().positive().max(2147483647)
export const cents = z
  .string()
  .regex(/^\d{1,7}(\.\d{1,2})?$/)
  .transform((x) => Math.round(Number(x) * 100))
const deal = z.string().regex(/^[\w%+\/=.-]{1,256}$/)
const thumb = z.string().max(2048).transform(allowImage).catch('')
const name = z
  .string()
  .trim()
  .min(1)
  .max(500)
  .transform((s) => s.replace(/\s+/g, ' '))
const steam = id.nullish().catch(null)
const score = z.coerce.number().int().min(0).max(100).nullish().catch(null)
const storeSchema = z.object({
  storeID: id,
  storeName: name,
  isActive: z.coerce.number().int(),
  images: z.object({ icon: z.string().regex(/^\/img\/stores\/icons\/[\w.-]+$/) }),
})
const listing = z.object({
  gameID: id,
  title: name,
  thumb,
  steamAppID: steam,
  releaseDate: z.coerce.number().catch(0),
  steamRatingPercent: score,
  steamRatingCount: z.coerce.number().int().nonnegative().catch(0),
  metacriticScore: score,
  storeID: id,
  dealID: deal,
  salePrice: cents,
  normalPrice: cents,
})
const lookup = z.object({
  info: z.object({ title: name, steamAppID: steam, thumb }),
  cheapestPriceEver: z.object({ price: cents, date: z.coerce.number().int().nonnegative() }).nullish(),
  deals: z.array(z.object({ storeID: id, dealID: deal, price: cents, retailPrice: cents })),
})

function fetchRate() {
  return source(
    'https://api.frankfurter.dev/v2/rate/USD/NPR',
    z.object({
      base: z.literal('USD'),
      quote: z.literal('NPR'),
      rate: z.number().positive().max(10000),
      date: z.iso.date(),
    }),
    14400,
  )
}
const rateCache = feedCache<Awaited<ReturnType<typeof fetchRate>>>(1, 14_400_000)
export async function fx(): Promise<Rate | null> {
  try {
    const { data, stale } = await rateCache('USD/NPR', fetchRate)
    const age = Date.now() - Date.parse(data.date)
    if (age > 7 * 86400000) return null
    return { rate: data.rate, date: data.date, stale: stale || age > 3 * 86400000 }
  } catch {
    return null
  }
}
export async function storesFeed() {
  const r = await source(api + 'stores', z.array(storeSchema).min(1), 86400)
  return {
    ...r,
    data: r.data.map((s): Store => ({
      id: s.storeID,
      name: s.storeName,
      active: !!s.isActive,
      icon: 'https://www.cheapshark.com' + s.images.icon,
    })),
  }
}
export async function dealsFeed(params: Record<string, string>, stores: Store[]) {
  const r = await source(api + 'deals?' + new URLSearchParams(params), z.array(listing))
  const games = new Map<number, Game>()
  for (const d of r.data) {
    const store = stores.find((s) => s.id === d.storeID && s.active)
    if (!store) continue
    const game: Game = games.get(d.gameID) ?? {
      id: d.gameID,
      title: d.title,
      thumb: d.thumb,
      steam: d.steamAppID ?? null,
      year: d.releaseDate > 0 ? new Date(d.releaseDate * 1000).getUTCFullYear() : null,
      score: d.steamRatingPercent || null,
      reviews: d.steamRatingCount || null,
      critic: d.metacriticScore || null,
      low: null,
      lowAt: null,
      checked: r.checked,
      offers: [],
    }
    game.offers.push({ price: d.salePrice, retail: d.normalPrice, deal: d.dealID, store })
    games.set(d.gameID, game)
  }
  for (const g of games.values()) g.offers.sort((a, b) => a.price - b.price)
  return { ...r, data: [...games.values()] }
}
export async function lookupFeed(ids: number[], stores: Store[]) {
  z.array(id).min(1).max(25).parse(ids)
  const r = await source(
    api + 'games?ids=' + [...ids].sort((a, b) => a - b).join(','),
    z.union([z.record(z.string(), lookup), z.tuple([])]),
  )
  const games: Game[] = []
  for (const id of ids) {
    const d = Array.isArray(r.data) ? null : r.data[id]
    if (!d) continue
    const offers: Offer[] = []
    for (const o of [...d.deals].sort((a, b) => a.price - b.price)) {
      const store = stores.find((s) => s.id === o.storeID && s.active)
      if (store && !offers.some((v) => v.store.id === store.id))
        offers.push({ store, price: o.price, retail: o.retailPrice, deal: o.dealID })
    }
    const low = d.cheapestPriceEver
    games.push({
      id,
      title: d.info.title,
      thumb: d.info.thumb,
      steam: d.info.steamAppID ?? null,
      offers,
      score: null,
      reviews: null,
      critic: null,
      year: null,
      checked: r.checked,
      low: low?.price ?? null,
      lowAt: low?.date ? new Date(low.date * 1000).toISOString() : null,
    })
  }
  return { ...r, data: games }
}
