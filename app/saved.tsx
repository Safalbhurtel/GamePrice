import { compare, context } from '@/lib/catalogue'
import { library, owner } from '@/lib/library'
import { Empty, Row, Stale, Stamp } from './games'
export default async function Saved({ alerts = false }: { alerts?: boolean }) {
  const user = await owner()
  const data = await library(user)
  const ids = alerts ? data.alerts.map((a) => a.game) : data.wishlist
  const header = (
    <>
      <h1>{alerts ? 'Price alerts' : 'Wishlist'}</h1>
      <p className="intro">
        {alerts
          ? 'One-time in-app notifications for this browser. Open the bell on a game to set or edit a target.'
          : 'Games saved on this browser. Use the bell to track a target price.'}
      </p>
    </>
  )
  if (!ids.length)
    return (
      <>
        {header}
        <Empty>{alerts ? 'No alerts set yet.' : 'Your wishlist is empty.'}</Empty>
      </>
    )
  const ctx = await context()
  const { games, stale } = await compare(ids, ctx.stores, ctx.rate)
  const current = alerts ? (await library(user)).alerts : []
  return (
    <>
      {header}
      {(stale || ctx.stale) && <Stale />}
      {games.map((g) => (
        <Row key={g.id} game={g} alert={current.find((a) => a.game === g.id)} />
      ))}
      <Stamp
        checked={
          games
            .map((g) => g.checked)
            .filter(Boolean)
            .sort()[0] || null
        }
      />
    </>
  )
}
