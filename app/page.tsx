import { Suspense } from 'react'
import Link from 'next/link'
import { browse, directory, highlights, onSale, recentQuery } from '@/lib/catalogue'
import { fx } from '@/lib/providers'
import { DealList, DealTabs, Highlights, Stale, Empty } from './games'
import { summary, type Store } from '@/lib/model'
export const metadata = { alternates: { canonical: '/' } }
async function Picks({ stores }: { stores: Store[] }) {
  let data
  try {
    data = await highlights(stores, await fx())
  } catch (e) {
    console.error(e)
    return <Empty>Featured prices are temporarily unavailable.</Empty>
  }
  const games = data.games.map(summary)
  const features = data.features.map((f) => games.find((g) => g.id === f.id)!)
  return (
    <>
      {data.stale && <Stale />}
      <Highlights games={games} features={features} />
    </>
  )
}
async function Deals({ tab, stores }: { tab: string; stores: Store[] }) {
  let r
  try {
    r = await browse(
      {
        ...recentQuery,
        sortBy: tab === 'recent' ? recentQuery.sortBy : tab === 'discount' ? 'Savings' : 'DealRating',
      },
      stores,
    )
  } catch (e) {
    console.error(e)
    return <Empty>Deals could not be loaded. Try again in a few minutes.</Empty>
  }
  const deals = r.data.filter(onSale)
  if (!deals.length) return <Empty>No matching offers at the moment.</Empty>
  return (
    <>
      {r.stale && <Stale />}
      <DealList games={deals.slice(0, 10).map(summary)} checked={r.checked} />
      <Link className="button more" href={`/deals?sale=1&sort=${tab}`} prefetch={false}>
        Browse all deals
      </Link>
    </>
  )
}
export default async function Home({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const [{ tab: raw }, stores] = await Promise.all([searchParams, directory()])
  const tab = raw === 'discount' || raw === 'recent' ? raw : 'top'
  return (
    <>
      {stores.stale && <Stale />}
      <Suspense
        fallback={
          <div className="skeleton" role="status">
            Loading featured deals…
          </div>
        }
      >
        <Picks stores={stores.data} />
      </Suspense>
      <section className="block">
        <DealTabs tab={tab} />
        <Suspense key={tab} fallback={<div className="loading">Checking offers…</div>}>
          <Deals tab={tab} stores={stores.data} />
        </Suspense>
      </section>
    </>
  )
}
