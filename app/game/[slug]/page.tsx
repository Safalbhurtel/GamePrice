import { cache } from 'react'
import { notFound, permanentRedirect } from 'next/navigation'
import type { Metadata } from 'next'
import { compare, context, history } from '@/lib/catalogue'
import { artwork, gameUrl, slug } from '@/lib/model'
import { Details } from './details'

type Props = { params: Promise<{ slug: string }> }
const load = cache(async (path: string) => {
  const id = Number(path.match(/^(\d{1,10})(?:-|$)/)?.[1])
  if (!id || id > 2147483647) notFound()
  const ctx = await context()
  const {
    games: [game],
    stale,
  } = await compare([id], ctx.stores, ctx.rate)
  if (!game) notFound()
  if (slug(game) !== path) permanentRedirect(gameUrl(game))
  return { game, stale: ctx.stale || stale }
})
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { game: g } = await load((await params).slug)
  const title = `${g.title} PC prices & price history`
  return {
    title,
    description: `Compare ${g.title} across PC game stores in USD and estimated NPR. See historical lows and set a price alert in Nepal.`,
    alternates: { canonical: gameUrl(g) },
    openGraph: { title, url: gameUrl(g), images: artwork(g, 'header') ? [artwork(g, 'header')] : [] },
  }
}
export default async function GamePage({ params }: Props) {
  const { game: g, stale } = await load((await params).slug)
  const data = {
    '@context': 'https://schema.org',
    '@type': 'VideoGame',
    name: g.title,
    gamePlatform: 'PC',
    image: artwork(g, 'header') || undefined,
    offers: stale
      ? undefined
      : g.offers.map((o) => ({
          '@type': 'Offer',
          priceCurrency: 'USD',
          price: (o.price / 100).toFixed(2),
          seller: { '@type': 'Organization', name: o.store.name },
          url: `https://www.cheapshark.com/redirect?dealID=${o.deal}`,
        })),
  }
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, '\\u003c') }}
      />
      <Details game={g} stale={stale} points={await history(g.id)} />
    </>
  )
}
