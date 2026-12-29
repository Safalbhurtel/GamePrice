'use client'
import {
  createContext,
  useContext,
  useEffect,
  useState,
  useRef,
  useTransition,
  type ReactNode,
} from 'react'
import Link from 'next/link'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { Bell, ChevronDown, Heart, Moon, Search, Sun, X, BellRing, Check, Menu } from 'lucide-react'
import { money, type Game, type Currency, type Rate, type Library } from '@/lib/model'
import { updateLibrary } from './actions'
import { priceMs } from '@/lib/timing'

type Change = Parameters<typeof updateLibrary>[0]
type State = {
  rate: Rate | null
  currency: Currency
  price: (value: number) => string
  library: Library
  pending: boolean
  change: (input: Change) => Promise<boolean>
  watch: (g: Game) => void
}
const Preferences = createContext<State | null>(null)
export function useApp() {
  return useContext(Preferences)!
}
function remember(key: string, value: string) {
  document.cookie = `${key}=${value}; Path=/; SameSite=Lax; Max-Age=31536000`
}

export function Brand() {
  return (
    <Link className="brand" href="/" aria-label="GamePrice home" prefetch={false}>
      <svg width="35" height="35" viewBox="0 0 40 40" fill="currentColor" aria-hidden>
        <path d="M13 4h21c3 0 5 3 4 6l-1 4H25l1-2h-9l-6 16h10l1-4h-6l3-7h17l-5 14q-2 5-7 5H6q-6 0-4-6L10 8q1-3 3-4Z" />
      </svg>
      Game<span>Price</span>
    </Link>
  )
}
function Flag() {
  return (
    <svg width="17" height="21" viewBox="0 0 18 22" aria-hidden>
      <path d="M1 1v20h16L6 10h9Z" fill="#e63355" stroke="#5479ea" strokeWidth="1.4" />
      <path d="M3 6q2 2 4 0q-2 5-4 0" fill="white" />
      <circle fill="white" cx="5.6" cy="16" r="2" />
    </svg>
  )
}

export function Shell({
  children,
  theme,
  rate,
  currency: preferred,
  initial,
}: {
  children: ReactNode
  theme: string
  rate: Rate | null
  currency: Currency
  initial: Library | null
}) {
  const path = usePathname(),
    search = useSearchParams(),
    router = useRouter()
  const [light, setLight] = useState(theme === 'light'),
    [choice, setCurrency] = useState(preferred)
  const currency = rate ? choice : 'USD'
  // Local edits apply until a refresh supplies a newer server snapshot.
  const [edit, setEdit] = useState<{ base: Library | null; data: Library } | null>(null)
  const library = edit && edit.base === initial ? edit.data : (initial ?? { wishlist: [], alerts: [] })
  const [game, watch] = useState<Game | null>(null),
    [message, setMessage] = useState(''),
    [menu, setMenu] = useState(false)
  const [pending, start] = useTransition()
  const input = useRef<HTMLInputElement>(null)
  useEffect(() => {
    function closeOnBack() {
      setMenu(false)
      watch(null)
    }
    function dismiss(e: Event) {
      if (e.target instanceof Element && !e.target.closest('#navigation, [aria-controls="navigation"]'))
        setMenu(false)
    }
    window.addEventListener('popstate', closeOnBack)
    document.addEventListener('pointerdown', dismiss)
    document.addEventListener('focusin', dismiss)
    return () => {
      window.removeEventListener('popstate', closeOnBack)
      document.removeEventListener('pointerdown', dismiss)
      document.removeEventListener('focusin', dismiss)
    }
  }, [])
  useEffect(() => {
    let due = Date.now() + priceMs
    let timer: ReturnType<typeof setTimeout>
    const schedule = () => {
      clearTimeout(timer)
      if (document.hidden || !navigator.onLine) return
      if (Date.now() >= due) {
        due = Date.now() + priceMs
        router.refresh()
      }
      timer = setTimeout(schedule, Math.max(0, due - Date.now()))
    }
    const reconnect = () => {
      due = Date.now()
      schedule()
    }
    document.addEventListener('visibilitychange', schedule)
    window.addEventListener('online', reconnect)
    window.addEventListener('pageshow', schedule)
    schedule()
    return () => {
      clearTimeout(timer)
      document.removeEventListener('visibilitychange', schedule)
      window.removeEventListener('online', reconnect)
      window.removeEventListener('pageshow', schedule)
    }
  }, [router, path])
  useEffect(() => {
    function keys(e: KeyboardEvent) {
      if (
        ((e.ctrlKey || e.metaKey) && e.key === 'k') ||
        (e.key === '/' && !['INPUT', 'TEXTAREA', 'SELECT'].includes((e.target as HTMLElement).tagName))
      ) {
        e.preventDefault()
        input.current?.focus()
      }
      if (e.key === 'Escape') {
        setMenu(false)
        input.current?.blur()
      }
    }
    document.addEventListener('keydown', keys)
    return () => document.removeEventListener('keydown', keys)
  }, [])
  useEffect(() => {
    if (message) {
      const id = setTimeout(() => setMessage(''), 3800)
      return () => clearTimeout(id)
    }
  }, [message])
  function change(input: Change) {
    return new Promise<boolean>((resolve) =>
      start(async () => {
        try {
          const result = await updateLibrary(input)
          if (!result.data) {
            setMessage(result.error)
            resolve(false)
            return
          }
          setEdit({ base: initial, data: result.data })
          setMessage(
            {
              save: 'Added to wishlist',
              remove: 'Removed from wishlist',
              watch: result.data.alerts.find((a) => a.game === input.id)?.fired
                ? 'Target reached! Check your alerts.'
                : 'Price alert saved',
              cancel: 'Price alert removed',
            }[input.type],
          )
          // Only these routes render the modified list on the server. Other views use result.data.
          if (path === '/alerts' || path === '/wishlist') router.refresh()
          resolve(true)
        } catch {
          setMessage('Unable to save. Please try again.')
          resolve(false)
        }
      }),
    )
  }
  const price = (cents: number) =>
    currency === 'NPR' && rate
      ? 'Rs. ' + Math.round((cents * rate.rate) / 100).toLocaleString('en-US')
      : money(cents, 'USD')
  const notifications = library.alerts.filter((a) => a.fired).length
  return (
    <Preferences.Provider value={{ currency, rate, library, price, change, pending, watch }}>
      <a className="skip" href="#main">
        Skip to content
      </a>
      <header className="top">
        <div className="wrap bar">
          <button
            className="plain mobile"
            onClick={() => setMenu(!menu)}
            aria-expanded={menu}
            aria-controls="navigation"
            aria-label="Navigation"
          >
            {menu ? <X /> : <Menu />}
          </button>
          <Brand />
          <nav id="navigation" className={menu ? 'shown' : ''}>
            {[
              ['/', 'Discover'],
              ['/deals', 'Deals'],
              ['/stores', 'Stores'],
            ].map(([href, text]) => (
              <Link
                key={href}
                prefetch={false}
                onClick={() => setMenu(false)}
                href={href}
                aria-current={path === href ? 'page' : undefined}
              >
                {text}
              </Link>
            ))}
          </nav>
          <form className="search" action="/deals" role="search">
            <Search size={19} />
            <input
              type="search"
              key={path + '?' + search.toString()}
              defaultValue={search.get('q') || ''}
              ref={input}
              name="q"
              aria-label="Search games"
              placeholder="Search games..."
              maxLength={100}
            />
            <kbd>/</kbd>
          </form>
          <div className="tools">
            <label className="currency">
              {currency === 'NPR' ? <Flag /> : '$'}
              {currency}
              <ChevronDown size={14} />
              <select
                aria-label="Display currency"
                value={currency}
                onChange={(e) => {
                  setCurrency(e.target.value as Currency)
                  remember('currency', e.target.value)
                }}
              >
                <option disabled={!rate} value="NPR">
                  NPR · Nepali rupee
                </option>
                <option value="USD">USD · US dollar</option>
              </select>
            </label>
            <span className="divider" />
            <button
              className="plain"
              aria-label={`Switch to ${light ? 'dark' : 'light'} theme`}
              onClick={() => {
                const t = light ? 'dark' : 'light'
                document.documentElement.dataset.theme = t
                remember('theme', t)
                setLight(!light)
              }}
            >
              {light ? <Moon /> : <Sun />}
            </button>
            <Link
              className="plain"
              aria-label={`Price alerts${notifications ? `, ${notifications} reached` : ''}`}
              href="/alerts"
              prefetch={false}
            >
              <Bell />
              {notifications > 0 && <i className="dot" />}
            </Link>
            <Link className="plain wishlist" href="/wishlist" aria-label="Wishlist" prefetch={false}>
              <Heart />
              <span>Wishlist</span>
              {library.wishlist.length > 0 && <small>{library.wishlist.length}</small>}
            </Link>
          </div>
        </div>
      </header>
      <main className="wrap" id="main">
        {!initial && <p className="notice">Your saved games are unavailable. Try refreshing.</p>}
        {(!rate || rate.stale) && (
          <p className="notice">
            {rate
              ? 'Using an older NPR exchange rate.'
              : 'NPR rates unavailable. Showing original USD prices.'}
          </p>
        )}
        {children}
      </main>
      <footer>
        <div className="wrap">
          <Brand />
          <div>
            US store prices via <a href="https://www.cheapshark.com/">CheapShark</a>. Check regional
            availability and taxes before purchase.
            <br />
            {rate && (
              <>
                NPR estimates via <a href="https://frankfurter.dev/">Frankfurter</a> · $1 = Rs.{' '}
                {rate.rate} · {rate.date}
              </>
            )}
          </div>
        </div>
      </footer>
      {game && <AlertDialog game={game} close={() => watch(null)} message={message} />}
      <div role="status" className={message && !game ? 'toast' : ''}>
        {!game && message}
      </div>
    </Preferences.Provider>
  )
}

function AlertDialog({ game, close, message }: { game: Game; close: () => void; message: string }) {
  const { change, currency, library, rate, pending } = useApp()
  const ref = useRef<HTMLDialogElement>(null)
  const alert = library.alerts.find((a) => a.game === game.id)
  const [unit, set] = useState<Currency>(alert?.currency || currency)
  useEffect(() => {
    ref.current?.showModal()
  }, [])
  return (
    <dialog
      ref={ref}
      aria-labelledby="alert-title"
      onClose={close}
      onClick={(e) => {
        if (e.target === ref.current) close()
      }}
    >
      <form
        className="panel"
        onSubmit={async (e) => {
          e.preventDefault()
          const target = Math.round(Number(new FormData(e.currentTarget).get('target')) * 100)
          if (await change({ id: game.id, type: 'watch', target, currency: unit })) close()
        }}
      >
        <button type="button" className="plain close" aria-label="Close" onClick={close}>
          <X />
        </button>
        <BellRing className="accent" />
        <h2 id="alert-title">Price alert</h2>
        <strong>{game.title}</strong>
        <p>Notify me in GamePrice on this browser when the lowest price is at or below:</p>
        <div className="inline">
          <select
            value={unit}
            aria-label="Alert currency"
            onChange={(e) => set(e.target.value as Currency)}
          >
            <option disabled={!rate} value="NPR">
              NPR
            </option>
            <option>USD</option>
          </select>
          <input
            name="target"
            key={unit}
            aria-label="Target price"
            placeholder="Target price"
            type="number"
            min="0"
            max="10000000"
            step="0.01"
            required
            autoFocus
            defaultValue={alert?.currency === unit ? alert.target / 100 : undefined}
          />
        </div>
        {game.offers[0] && (unit === 'USD' || rate) && (
          <p>Listed price: {money(game.offers[0].price, unit, rate)}</p>
        )}
        {unit === 'NPR' && !rate && <p>Conversion is unavailable. Switch to USD or try again later.</p>}
        {message && <div role="status">{message}</div>}
        <button className="button primary" disabled={pending || (unit === 'NPR' && !rate)}>
          <Check size={18} />
          {alert ? 'Update alert' : 'Set alert'}
        </button>
        {alert && (
          <button
            className="button"
            type="button"
            disabled={pending}
            onClick={async () => {
              if (await change({ type: 'cancel', id: game.id })) close()
            }}
          >
            Delete alert
          </button>
        )}
      </form>
    </dialog>
  )
}
