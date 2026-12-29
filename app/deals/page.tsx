import Link from 'next/link'
import Form from 'next/form'
import { cookies } from 'next/headers'
import { ChevronLeft, ChevronRight, Search, SlidersHorizontal } from 'lucide-react'
import { browse, context } from '@/lib/catalogue'
import { filters, query, sorts } from '@/lib/filter'
import { summary } from '@/lib/model'
import { DealList, Stale } from '../games'
export const metadata = { title: 'Find PC games and deals', robots: { index: false } }
type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> }
export default async function Deals({ searchParams }: Props) {
  const [raw, ctx, jar] = await Promise.all([searchParams, context(), cookies()])
  const f = filters.parse(raw)
  const stores = ctx.stores.filter((s) => s.active)
  const chosen = stores.find((s) => s.id === f.store)
  if (!chosen) f.store = 0
  const unit = f.unit ?? (jar.get('currency')?.value === 'USD' || !ctx.rate ? 'USD' : 'NPR')
  const rate = unit === 'NPR' ? ctx.rate?.rate : 1
  const { sort, params, max } = query(f, rate || 1)
  const r = await browse(params, stores)
  const games = r.data.filter((g) => Math.round(g.offers[0].price * (rate || 1)) <= max)
  function href(page: number) {
    const url = new URLSearchParams({ page: String(page), unit })
    for (const [k, v] of Object.entries(f)) if (v && k !== 'page') url.set(k, String(v))
    return '/deals?' + url
  }
  return (
    <>
      {(ctx.stale || r.stale) && <Stale />}
      <h1>{f.q ? `Search results for “${f.q}”` : chosen ? chosen.name + ' deals' : 'Browse games'}</h1>
      <Form className="filters" action="/deals" key={JSON.stringify(f)} prefetch={false}>
        <label>
          Game title
          <input name="q" type="search" maxLength={100} defaultValue={f.q} placeholder="All games" />
        </label>
        <label>
          Store
          <select name="store" defaultValue={f.store || ''}>
            <option value="">All stores</option>
            {stores.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          Steam reviews
          <select name="rating" defaultValue={f.rating ?? ''}>
            <option value="">Any score</option>
            {[70, 80, 90, 95].map((x) => (
              <option key={x} value={x}>
                {x}% positive or more
              </option>
            ))}
          </select>
        </label>
        <div className="budget">
          <label htmlFor="max-price">Max price</label>
          <div className="inline">
            <input
              id="max-price"
              name="budget"
              type="number"
              placeholder="Any"
              min="0.01"
              max="10000000"
              step="0.01"
              defaultValue={f.budget}
            />
            <select aria-label="Budget currency" name="unit" defaultValue={unit}>
              <option disabled={!ctx.rate}>NPR</option>
              <option>USD</option>
            </select>
          </div>
        </div>
        <label>
          Sort by
          <select name="sort" defaultValue={sort}>
            {Object.entries(sorts).map(([id, label]) => (
              <option key={id} value={id}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <label className="onsale">
          <input name="sale" value="1" type="checkbox" defaultChecked={!!f.sale} /> On sale only
        </label>
        <div className="filteractions">
          <Link href="/deals" prefetch={false}>
            Reset
          </Link>
          <button className="button primary">
            <SlidersHorizontal /> Apply filters
          </button>
        </div>
      </Form>
      {!rate && f.budget ? (
        <p className="notice">NPR conversion is unavailable. Choose a USD budget.</p>
      ) : (
        <>
          {games.length ? (
            <>
              <p className="stamp">
                Lowest matching offer per game on this page · Open a game to compare all stores
              </p>
              <DealList games={games.map(summary)} checked={r.checked} />
            </>
          ) : (
            <div className="empty">
              <Search size={28} />
              <h2>No matching games {r.pages > 1 && 'on this page'}</h2>
              <p>Try a shorter title, different filters or another page.</p>
            </div>
          )}
          {(f.page > 1 || r.pages > 1) && (
            <div className="pagination">
              {f.page > 1 && (
                <Link href={href(f.page - 1)} prefetch={false} className="button">
                  <ChevronLeft /> Previous
                </Link>
              )}
              Page {f.page} of {Math.max(f.page, r.pages)}
              {f.page < r.pages && (
                <Link href={href(f.page + 1)} prefetch={false} className="button">
                  Next <ChevronRight />
                </Link>
              )}
            </div>
          )}
        </>
      )}
    </>
  )
}
