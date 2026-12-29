'use client'
import { ArrowUpRight, ChartNoAxesCombined, ChevronRight, Tags } from 'lucide-react'
import Link from 'next/link'
import { dateLabel, money, type Game, type DailyPrice } from '@/lib/model'
import { useApp } from '../../shell'
import { StoreMark, Art, Meta, Save, Watch, Stamp, Discount, Stale } from '../../games'

function Change({ value }: { value: number | null }) {
  if (value === null) return null
  return (
    <span className={value < 0 ? 'accent' : value > 0 ? 'rise' : 'muted'}>
      {value === 0 ? 'Unchanged' : `${value > 0 ? '+' : '−'}${money(Math.abs(value), 'USD')}`} vs
      previous day
    </span>
  )
}
function History({ points }: { points: DailyPrice[] }) {
  const valid = points.flatMap((p) => (p.price === null ? [] : [p.price]))
  if (!valid.length) return <p>No available offers recorded yet.</p>
  const min = Math.min(...valid),
    max = Math.max(...valid)
  const latest = points.at(-1)!
  const start = Date.parse(points[0].day),
    end = Date.parse(latest.day)
  const x = (p: DailyPrice) => 12 + (576 * (Date.parse(p.day) - start)) / (end - start || 1)
  const y = (p: DailyPrice) => (max === min ? 80 : 140 - (120 * (p.price! - min)) / (max - min))
  return (
    <>
      <p>Last observed best price each day · Nepal time</p>
      <div className="dailySummary">
        <strong>{latest.price === null ? 'Unavailable' : money(latest.price, 'USD')}</strong>
        <Change value={latest.change} />
      </div>
      {points.length > 1 ? (
        <>
          <svg
            className="chart"
            viewBox="0 0 600 160"
            role="img"
            aria-label="Daily best prices in USD. Values in daily records below."
          >
            {[20, 80, 140].map((i) => (
              <path d={`M0 ${i}h600`} stroke="var(--stroke)" key={i} />
            ))}
            {points.map(
              (p, i) =>
                p.price !== null && (
                  <g key={p.checked}>
                    {i > 0 && p.change !== null && (
                      <path
                        d={`M${x(points[i - 1])} ${y(points[i - 1])} H${x(p)} V${y(p)}`}
                        stroke="currentColor"
                        fill="none"
                      />
                    )}
                    <circle cx={x(p)} cy={y(p)} r={points.length > 75 ? 2 : 5} fill="currentColor">
                      <title>{`${dateLabel(p.checked, true)} · ${money(p.price, 'USD')} at ${p.name}`}</title>
                    </circle>
                  </g>
                ),
            )}
          </svg>
          <div className="chartDates">
            {[points[0], points[points.length - 1]].map((p) => (
              <time key={p.checked} dateTime={p.checked}>
                {dateLabel(p.checked)}
              </time>
            ))}
          </div>
          <p>
            {min === max
              ? `Observed price: ${money(min, 'USD')}`
              : `Observed range: ${money(min, 'USD')} – ${money(max, 'USD')}`}
          </p>
        </>
      ) : (
        <p>One day recorded. The chart will appear after a check on another Nepal calendar day.</p>
      )}
      <details open={points.length < 4}>
        <summary>
          {points.length} daily {points.length === 1 ? 'record' : 'records'}
        </summary>
        <div className="timeline">
          {[...points].reverse().map((p) => (
            <div key={p.day}>
              <time dateTime={p.checked}>{dateLabel(p.checked, true)}</time>
              <b>{p.price === null ? 'Unavailable' : money(p.price, 'USD')}</b>
              <div className="dailyDetails">
                <span>
                  {p.name && `${p.name} · `}
                  {p.checks} {p.checks === 1 ? 'check' : 'checks'}
                </span>
                <Change value={p.change} />
                {p.low !== null && p.high !== null && p.low !== p.high && (
                  <span>
                    Day range: {money(p.low, 'USD')} – {money(p.high, 'USD')}
                  </span>
                )}
              </div>
            </div>
          ))}
        </div>
      </details>
    </>
  )
}
export function Details({
  game: g,
  stale,
  points,
}: {
  game: Game
  stale: boolean
  points: DailyPrice[]
}) {
  const { currency, rate } = useApp(),
    best = g.offers[0]
  function amount(value: number) {
    return (
      <div className="amount">
        <b>{money(value, currency, rate)}</b>
        {rate && <small>{money(value, currency === 'USD' ? 'NPR' : 'USD', rate)}</small>}
      </div>
    )
  }
  return (
    <>
      <div className="crumb">
        <Link href="/">Discover</Link>
        <ChevronRight size={14} />
        <Link href="/deals">Games</Link>
      </div>
      {stale && <Stale />}
      <section className="gamehead">
        <div className="boxart">
          <Art game={g} eager />
        </div>
        <div>
          <h1>{g.title}</h1>
          <Meta game={g} />
          <div className="actions">
            <Watch game={g} text />
            <Save game={g} />
          </div>
        </div>
      </section>
      <div className="compare">
        <section>
          <h2>
            <Tags className="accent" />
            Store prices
          </h2>
          <Stamp checked={g.checked} />
          {!best && (
            <p>
              {g.checked ? 'No active offers reported.' : 'Couldn’t refresh offers. Try again later.'}
            </p>
          )}
          {g.offers.map((o) => (
            <div className="offer" key={o.store.id}>
              <div>
                <StoreMark store={o.store} />
                {best.price === o.price && <small className="accent">Best price</small>}
              </div>
              <div className="was">
                {o.retail > o.price && <del>{money(o.retail, currency, rate)}</del>}{' '}
                <Discount offer={o} />
              </div>
              {amount(o.price)}
              <a
                className={`button ${o.price === best.price ? 'primary' : ''}`}
                href={`https://www.cheapshark.com/redirect?dealID=${o.deal}`}
                target="_blank"
                rel="noopener noreferrer sponsored"
                aria-label={`Open ${o.store.name} deal in a new tab`}
              >
                View deal <ArrowUpRight />
              </a>
            </div>
          ))}
          <p className="stamp">
            Offers link through CheapShark. Check activation in Nepal before buying.{' '}
            {rate &&
              `NPR estimates use the ${rate.date} Frankfurter rate of Rs. ${rate.rate} per USD, excluding bank fees and taxes.`}
          </p>
        </section>
        <section className="history">
          <h2>
            <ChartNoAxesCombined className="accent" />
            Price history
          </h2>
          {g.low !== null && (
            <div className="low">
              <div>
                All-time low<small>CheapShark{g.lowAt && ` · ${dateLabel(g.lowAt)}`}</small>
              </div>
              {amount(g.low)}
            </div>
          )}
          <h3>Daily price changes</h3>
          <History points={points} />
        </section>
      </div>
    </>
  )
}
