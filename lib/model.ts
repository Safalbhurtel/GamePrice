export type Currency = 'USD' | 'NPR'
export type DailyPrice = {
  day: string
  checked: string
  name: string | null
  price: number | null
  low: number | null
  high: number | null
  checks: number
  change: number | null
}
export type Rate = { rate: number; date: string; stale: boolean }
export type Store = { id: number; name: string; icon: string; active: boolean }
export type Offer = { store: Store; price: number; retail: number; deal: string }
export type Game = {
  id: number
  title: string
  thumb: string
  steam: number | null
  year: number | null
  score: number | null
  critic: number | null
  reviews: number | null
  low: number | null
  lowAt: string | null
  checked: string | null
  offers: Offer[]
  storeCount?: number
}
// List views display only the winning offer; store links belong on comparison pages.
export function summary(game: Game): Game {
  return {
    ...game,
    storeCount: game.offers.length,
    offers: game.offers.slice(0, 1).map((o) => ({ ...o, deal: '' })),
  }
}
export type Alert = {
  game: number
  currency: Currency
  target: number
  fired: string | null
  matched: number | null
}
export type Library = { wishlist: number[]; alerts: Alert[] }
export function slug(g: Pick<Game, 'id' | 'title'>) {
  return `${g.id}-${
    g.title
      .toLowerCase()
      .normalize('NFKD')
      .replace(/[^a-z0-9]+/g, '-')
      .slice(0, 90)
      .replace(/^-|-$/g, '') || 'pc'
  }`
}
export function gameUrl(g: Pick<Game, 'id' | 'title'>) {
  return `/game/${slug(g)}`
}
export function saving(o: Pick<Offer, 'retail' | 'price'>) {
  return o.retail > o.price ? Math.round(100 * (1 - o.price / o.retail)) : 0
}
const rupees = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 })
export function money(cents: number, currency: Currency, rate: Rate | null = null) {
  if (currency === 'USD') return '$' + (cents / 100).toFixed(2)
  const local = rate ? Math.round(cents * rate.rate) : cents
  return 'Rs. ' + rupees.format(local / 100)
}
const dateOptions: Intl.DateTimeFormatOptions = {
  timeZone: 'Asia/Kathmandu',
  day: 'numeric',
  month: 'short',
  year: 'numeric',
}
const day = new Intl.DateTimeFormat('en-GB', dateOptions)
const timestamp = new Intl.DateTimeFormat('en-GB', {
  ...dateOptions,
  hour: '2-digit',
  minute: '2-digit',
})
export function dateLabel(iso: string, withTime = false) {
  const date = Date.parse(iso)
  return withTime ? timestamp.format(date) + ' NPT' : day.format(date)
}
export function artwork(g: Pick<Game, 'steam' | 'thumb'>, type: 'header' | 'library_hero' | 'compact') {
  if (!g.steam || g.thumb.includes('/subs/') || g.thumb.includes('/bundles/')) return g.thumb
  const base = `https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/${g.steam}/`
  if (type === 'compact') {
    // Newer listings may only expose a versioned capsule, with no legacy header.
    const path = g.thumb.split('?')[0]
    if (path.startsWith(base) && /^[a-f0-9]{40}\/capsule_231x87\.jpg$/.test(path.slice(base.length)))
      return path
    return base + 'header.jpg'
  }
  return base + type + '.jpg'
}
