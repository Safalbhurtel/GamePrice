'use client'
import { useState, useRef, useEffect, useSyncExternalStore, type ReactNode } from 'react'
import Link from 'next/link'
import Image from 'next/image'
import {
  ArrowRight,
  Heart,
  Bell,
  BellRing,
  ChevronLeft,
  ChevronRight,
  TrendingUp,
  ThumbsUp,
  Zap,
  Monitor,
  Flame,
  Tags,
  Clock3,
  SlidersHorizontal,
  ArrowDownToLine,
  ImageOff,
  Pause,
  Play,
  Store as StoreIcon,
} from 'lucide-react'
import {
  artwork,
  gameUrl,
  money,
  saving,
  dateLabel,
  type Game,
  type Store,
  type Offer,
  type Alert,
} from '@/lib/model'
import { useApp } from './shell'
import { priceMinutes, spotlightMs } from '@/lib/timing'

export function Art({
  game: g,
  hero = false,
  banner = false,
  eager = false,
  compact = false,
}: {
  game: Game
  hero?: boolean
  banner?: boolean
  eager?: boolean
  compact?: boolean
}) {
  const [failed, set] = useState<string[]>([])
  const url = artwork(g, hero || banner ? 'library_hero' : compact ? 'compact' : 'header')
  if (url !== g.thumb && !failed.includes('optimized')) {
    const width = hero ? 1920 : banner ? 640 : compact ? 128 : eager ? 460 : 256
    return (
      <Image
        src={url}
        className="art"
        alt=""
        width={width}
        height={hero || banner ? Math.round((width * 620) / 1920) : Math.round((width * 215) / 460)}
        sizes={hero ? '(max-width: 960px) 960px, (max-width: 1420px) 94vw, 1280px' : undefined}
        loading={compact || banner ? 'lazy' : 'eager'}
        fetchPriority={hero ? 'high' : compact ? 'low' : 'auto'}
        onError={() => set(['optimized'])}
      />
    )
  }
  const src = failed.includes(url) ? g.thumb : url
  if (!src || failed.includes(src))
    return (
      <span className="noart">
        <ImageOff />
      </span>
    )
  return (
    <Image
      unoptimized
      width={hero || banner ? 1920 : 460}
      height={hero || banner ? 620 : 215}
      className="art"
      src={src}
      alt=""
      decoding="async"
      loading={compact || banner ? 'lazy' : 'eager'}
      fetchPriority={hero ? 'high' : compact ? 'low' : 'auto'}
      onError={() => set((previous) => [...previous, src])}
    />
  )
}
export function StoreMark({ store }: { store: Store }) {
  return (
    <span className="store">
      <Image
        unoptimized
        src={store.icon}
        width={17}
        height={17}
        loading="lazy"
        alt=""
        onError={(e) => (e.currentTarget.hidden = true)}
      />
      {store.name}
    </span>
  )
}
export function Save({ game: g }: { game: Game }) {
  const { change, pending, library } = useApp(),
    active = library.wishlist.includes(g.id)
  const label = active ? `Remove ${g.title} from wishlist` : `Add ${g.title} to wishlist`
  return (
    <button
      className={'square save' + (active ? ' selected' : '')}
      aria-label={label}
      title={label}
      aria-pressed={active}
      disabled={pending}
      onClick={() => change({ type: active ? 'remove' : 'save', id: g.id })}
    >
      <Heart fill={active ? 'currentColor' : 'none'} />
    </button>
  )
}
export function Watch({ game: g, text = false }: { game: Game; text?: boolean }) {
  const { watch, library } = useApp(),
    active = library.alerts.some((a) => a.game === g.id)
  const label = active ? 'Edit alert' : 'Set price alert'
  return (
    <button
      className={(text ? 'button' : 'square') + (active ? ' selected' : '')}
      onClick={() => watch(g)}
      title={label}
      aria-label={`${label} for ${g.title}`}
    >
      {active ? <BellRing /> : <Bell />}
      {text && label}
    </button>
  )
}
export function Discount({ offer }: { offer: Offer }) {
  const percent = saving(offer)
  return percent > 0 ? <span className="discount">-{percent}%</span> : null
}
export function Meta({ game: g }: { game: Game }) {
  const count = g.storeCount ?? g.offers.length
  return (
    <div className="meta">
      <span>
        <Monitor size={16} />
        PC
      </span>
      {g.year && <span>{g.year}</span>}
      {g.score && (
        <span title={`${g.reviews?.toLocaleString('en-US')} Steam reviews`}>
          <ThumbsUp size={15} className="accent" />
          {g.score}% positive
        </span>
      )}
      {count > 0 && (
        <span>
          {count} {count === 1 ? 'store' : 'stores'}
        </span>
      )}
    </div>
  )
}
function subscribeVisibility(update: () => void) {
  document.addEventListener('visibilitychange', update)
  return () => document.removeEventListener('visibilitychange', update)
}
function Spotlight({ features, banners }: { features: Game[]; banners: Game[] }) {
  // Only show the controls when their click handlers are ready.
  const interactive = useSyncExternalStore(
    subscribeVisibility,
    () => !document.hidden,
    () => false,
  )
  const [selection, select] = useState({ slide: 0, turn: 0 })
  const count = features.length
  const index = selection.slide % count
  const region = useRef<HTMLDivElement>(null)
  const [inView, setInView] = useState(true)
  const [paused, setPaused] = useState(false)
  const controls = interactive && count > 1
  const playing = controls && !paused && inView
  // On smaller feeds, the first two slides can reappear beside later slides.
  const alternate = banners.length === 2 ? features.slice(0, 2) : banners.slice(2)
  const pair = Math.floor(index / 2) % 2 ? alternate : banners.slice(0, 2)
  useEffect(() => {
    const el = region.current
    if (!el || typeof IntersectionObserver === 'undefined') return
    const observer = new IntersectionObserver(([entry]) => setInView(entry.isIntersecting))
    observer.observe(el)
    return () => observer.disconnect()
  }, [])
  useEffect(() => {
    if (!playing) return
    const timer = setTimeout(() => {
      select({ slide: (index + 1) % count, turn: selection.turn + 1 })
    }, spotlightMs)
    return () => clearTimeout(timer)
  }, [playing, index, count, selection.turn])
  const touch = useRef<{ x: number; y: number } | null>(null)
  function step(direction: number) {
    select(({ slide, turn }) => ({ slide: (slide + count + direction) % count, turn: turn + 1 }))
  }
  const { price, currency } = useApp()
  const g = features[index],
    o = g.offers[0]
  return (
    <div ref={region} className={banners.length ? 'showcase' : undefined}>
      <section
        className="hero"
        aria-label="Featured deals"
        aria-roledescription="carousel"
        onKeyDown={(e) => {
          if (e.altKey || e.metaKey || e.ctrlKey || !['ArrowLeft', 'ArrowRight'].includes(e.key)) return
          e.preventDefault()
          step(e.key === 'ArrowLeft' ? -1 : 1)
        }}
        onTouchStart={(e) => {
          const point = e.touches[0]
          touch.current = e.touches.length === 1 ? { x: point.clientX, y: point.clientY } : null
        }}
        onTouchCancel={() => {
          touch.current = null
        }}
        onTouchEnd={(e) => {
          if (!touch.current) return
          const dx = e.changedTouches[0].clientX - touch.current.x
          const dy = e.changedTouches[0].clientY - touch.current.y
          touch.current = null
          if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) step(dx < 0 ? 1 : -1)
        }}
      >
        <Art game={g} hero key={g.id} />
        <div className="shade" />
        {controls && (
          <button
            type="button"
            className="square rotation"
            aria-label={paused ? 'Play featured deals' : 'Pause featured deals'}
            onClick={() => setPaused((value) => !value)}
          >
            {paused ? <Play size={15} fill="currentColor" /> : <Pause size={15} fill="currentColor" />}
          </button>
        )}
        <div className="copy" aria-live={playing ? 'off' : 'polite'}>
          <div className="kicker">
            <Zap size={16} fill="currentColor" /> Deal spotlight
          </div>
          <h1 className={g.title.length > 21 ? 'long' : ''}>
            <Link href={gameUrl(g)} prefetch={false}>
              {g.title}
            </Link>
          </h1>
          <Meta game={g} />
          <div className="heroPrice">
            <Discount offer={o} />
            <strong>{price(o.price)}</strong>
            <del>{price(o.retail)}</del>
            {currency === 'NPR' && <small>{money(o.price, 'USD')}</small>}
          </div>
          <div className="actions">
            <Link href={gameUrl(g)} prefetch={false} className="button primary">
              Compare prices <ArrowRight size={18} />
            </Link>
            <Save game={g} />
            <Watch game={g} />
          </div>
        </div>
        {controls && (
          <div className="slides" role="group" aria-label="Choose a featured deal">
            <button
              type="button"
              className="square"
              aria-label="Previous featured deal"
              onClick={() => step(-1)}
            >
              <ChevronLeft />
            </button>
            <div>
              {features.map((f, i) => (
                <button
                  type="button"
                  aria-label={`Show ${f.title}, ${i + 1} of ${features.length}`}
                  title={f.title}
                  key={f.id}
                  aria-pressed={index === i}
                  onClick={() => select(({ turn }) => ({ slide: i, turn: turn + 1 }))}
                >
                  {playing && index === i && (
                    <span
                      aria-hidden
                      className="slideProgress"
                      key={selection.turn}
                      style={{ animationDuration: `${spotlightMs}ms` }}
                    />
                  )}
                </button>
              ))}
            </div>
            <button
              type="button"
              className="square"
              aria-label="Next featured deal"
              onClick={() => step(1)}
            >
              <ChevronRight />
            </button>
          </div>
        )}
      </section>
      {pair.length > 0 && (
        <div className="banners">
          {pair.map((game) => (
            <Banner key={game.id} game={game} />
          ))}
        </div>
      )}
    </div>
  )
}
function Banner({ game }: { game: Game }) {
  const { price } = useApp()
  const offer = game.offers[0]
  return (
    <Link className="banner" href={gameUrl(game)} prefetch={false}>
      <Art game={game} banner />
      <span className="bannerTag">
        {game.low === offer.price ? (
          <>
            <ArrowDownToLine size={14} />
            All-time low
          </>
        ) : (
          <>
            <StoreIcon size={14} />
            {game.storeCount === 1 ? offer.store.name : `${game.storeCount} stores`}
          </>
        )}
      </span>
      <h2 title={game.title}>{game.title}</h2>
      <div className="bannerPrice">
        <Discount offer={offer} />
        <strong>{price(offer.price)}</strong>
        <del>{price(offer.retail)}</del>
      </div>
      <span className="bannerArrow">
        <ArrowRight size={18} />
      </span>
    </Link>
  )
}
function Card({ game: g, showArt }: { game: Game; showArt: boolean }) {
  const { price } = useApp(),
    o = g.offers[0]
  return (
    <article className="card">
      <Link href={gameUrl(g)} prefetch={false}>
        <div className="cover">{showArt && <Art game={g} />}</div>
        <div className="cardinfo">
          <h3 title={g.title}>{g.title}</h3>
          <div className="cardline">
            <StoreMark store={o.store} />
            {g.low === o.price && (
              <span className="record">
                <ArrowDownToLine size={12} />
                All-time low
              </span>
            )}
          </div>
          <div className="cardprice">
            <Discount offer={o} />
            {o.retail > o.price && <del>{price(o.retail)}</del>}
            <strong>{price(o.price)}</strong>
          </div>
        </div>
      </Link>
      <Save game={g} />
    </article>
  )
}
function Rail({ games }: { games: Game[] }) {
  const rail = useRef<HTMLDivElement>(null)
  const [bounds, set] = useState({ start: true, end: false })
  const [loaded, setLoaded] = useState(5)
  useEffect(() => {
    const el = rail.current!
    function measure() {
      const start = el.scrollLeft <= 1
      const end = el.scrollWidth - el.clientWidth - el.scrollLeft < 2
      set((previous) => (previous.start === start && previous.end === end ? previous : { start, end }))
      const card = el.firstElementChild?.clientWidth
      if (card && el.scrollLeft > 0) {
        const visible = Math.ceil((el.scrollLeft + el.clientWidth) / card) + 1
        setLoaded((previous) => Math.max(previous, visible))
      }
    }
    const observer = new ResizeObserver(measure)
    observer.observe(el)
    el.addEventListener('scroll', measure)
    return () => {
      observer.disconnect()
      el.removeEventListener('scroll', measure)
    }
  }, [games.length])
  function move(dir: number) {
    const el = rail.current!
    if (dir > 0) setLoaded((n) => Math.min(games.length, n + 5))
    el.scrollBy({
      left: dir * el.clientWidth,
      behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
    })
  }
  return (
    <section className="block">
      <div className="sectitle">
        <h2>
          <TrendingUp className="accent" />
          Popular deals
        </h2>
        <Link className="all" href="/deals?sort=popular&sale=1" prefetch={false}>
          View all <ArrowRight size={16} />
        </Link>
        {!(bounds.start && bounds.end) && (
          <div className="railbuttons">
            <button
              aria-label="Previous games"
              className="square"
              disabled={bounds.start}
              onClick={() => move(-1)}
            >
              <ChevronLeft />
            </button>
            <button
              aria-label="Next games"
              className="square"
              disabled={bounds.end}
              onClick={() => move(1)}
            >
              <ChevronRight />
            </button>
          </div>
        )}
      </div>
      <div className="rail" ref={rail}>
        {games.map((g, i) => (
          <Card key={g.id} game={g} showArt={i < loaded} />
        ))}
      </div>
    </section>
  )
}
export function Highlights({ features, games }: { features: Game[]; games: Game[] }) {
  if (!features.length) return <Empty>No featured sales found. Try browsing all games.</Empty>
  const bannerCount = features.length >= 12 ? 4 : features.length >= 5 ? 2 : 0
  const banners = features.slice(1, 1 + bannerCount)
  const slides = [features[0], ...features.slice(1 + bannerCount)].slice(0, 8)
  const ranked = games
    .filter((g) => g.id !== features[0].id && !banners.some((b) => b.id === g.id))
    .sort((a, b) => b.offers[0].retail - a.offers[0].retail || (b.reviews || 0) - (a.reviews || 0))
  return (
    <>
      <Spotlight features={slides} banners={banners} />
      {ranked.length > 0 && <Rail games={ranked} />}
    </>
  )
}
export function Row({ game: g, alert }: { game: Game; alert?: Alert }) {
  const { price, currency } = useApp(),
    o = g.offers[0]
  return (
    <article className="line">
      <Link className="lineLink" href={gameUrl(g)} prefetch={false}>
        <div className="mini">
          <Art game={g} compact />
        </div>
        <div className="lineTitle">
          <h3>{g.title}</h3>
          {alert ? (
            <small className={alert.fired ? 'accent' : ''}>
              {alert.fired
                ? `Reached ${money(alert.matched!, alert.currency)} · ${dateLabel(alert.fired)}`
                : `Watching · ${money(alert.target, alert.currency)} or less`}
            </small>
          ) : (
            <small className="rowMeta">
              {o && (
                <span className="smallStore">
                  {o.store.name}
                  {saving(o) > 0 && <b> · −{saving(o)}%</b>}
                </span>
              )}
              <span className={o ? 'fullMeta' : undefined}>
                {g.year && `${g.year} · `}
                {g.score && `${g.score}% positive · `}PC
              </span>
            </small>
          )}
        </div>
        {o ? (
          <>
            <StoreMark store={o.store} />
            <div>
              <Discount offer={o} />
            </div>
            <div className="amount">
              <b>{price(o.price)}</b>
              <small>
                {currency === 'NPR' ? (
                  money(o.price, 'USD')
                ) : o.retail > o.price ? (
                  <del>{price(o.retail)}</del>
                ) : null}
              </small>
            </div>
          </>
        ) : (
          <span className="unavailable">No current price</span>
        )}
      </Link>
      <div className="rowtools">
        <Save game={g} />
        <Watch game={g} />
      </div>
      <Link className="plain go" href={gameUrl(g)} aria-label={`Compare ${g.title}`} prefetch={false}>
        <ChevronRight />
      </Link>
    </article>
  )
}
export function DealList({ games, checked }: { games: Game[]; checked: string }) {
  return (
    <>
      {games.map((g) => (
        <Row key={g.id} game={g} />
      ))}
      <Stamp checked={checked} />
    </>
  )
}
export function Stamp({ checked }: { checked: string | null }) {
  return (
    <p className="stamp">
      CheapShark · US prices · Refreshes every {priceMinutes} minutes{' '}
      {checked && (
        <>
          · Checked <time dateTime={checked}>{dateLabel(checked, true)}</time>
        </>
      )}
    </p>
  )
}
export function Stale() {
  return (
    <p className="notice" role="status">
      Refresh unavailable. Showing stored data. Confirm prices at the store.
    </p>
  )
}
export function Empty({ children }: { children: ReactNode }) {
  return (
    <div className="empty">
      <p>{children}</p>
      <Link href="/deals" className="button">
        Explore deals <ArrowRight size={17} />
      </Link>
    </div>
  )
}
export function DealTabs({ tab }: { tab: string }) {
  const tabs = [
    ['top', 'Best deals', 'Best deals', Flame],
    ['discount', 'Biggest discounts', 'Discounts', Tags],
    ['recent', 'Recently updated', 'Recent', Clock3],
  ] as const
  return (
    <div className="tabs" id="deals">
      {tabs.map(([id, title, short, Icon]) => (
        <Link
          href={`/?tab=${id}#deals`}
          key={id}
          prefetch={false}
          aria-current={id === tab ? 'page' : undefined}
        >
          <Icon size={19} />
          <span className="wide">{title}</span>
          <span className="short">{short}</span>
        </Link>
      ))}
      <Link className="button" href={`/deals?sale=1&sort=${tab}`} prefetch={false} aria-label="Filters">
        <SlidersHorizontal size={16} />
        <span>Filters</span>
      </Link>
    </div>
  )
}
