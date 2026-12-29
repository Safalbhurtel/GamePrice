import { z } from 'zod'
import { database } from './db'
import { priceSeconds } from './timing'

export class SourceError extends Error {}
const pending = new Map<string, Promise<unknown>>()

export async function consume(key: string, limit: number, seconds: number) {
  const { rows } = await database().query(
    `insert into limits values($1,1,now()+$2*interval '1 second')
    on conflict(key) do update set hits=case when limits.expires<=now() then 1 else limits.hits+1 end,
    expires=case when limits.expires<=now() then excluded.expires else limits.expires end returning hits`,
    [key, seconds],
  )
  return rows[0].hits <= limit
}
export function retrySeconds(header: string | null) {
  if (!header) return 120
  const delay = /^\d+$/.test(header)
    ? Number(header)
    : Math.ceil((Date.parse(header) - Date.now()) / 1000)
  return Number.isSafeInteger(delay) && delay > 0 ? delay : 120
}
type Result<T> = { data: T; checked: string; pages: number; stale: boolean }
async function request<T>(url: string, schema: z.ZodType<T>, ttl: number): Promise<Result<T>> {
  const db = database()
  const old = (await db.query('select payload,fetched from api_cache where key=$1', [url])).rows[0]
  const age = old ? (Date.now() - old.fetched.getTime()) / 1000 : Infinity
  const cached = old && schema.safeParse(old.payload.data)
  const previous = () => ({
    data: cached.data as T,
    checked: old.fetched.toISOString() as string,
    pages: Number(old.payload.pages),
    stale: age >= ttl,
  })
  if (age < ttl && cached.success) return previous()
  const host = new URL(url).host
  try {
    if (
      (await db.query('select 1 from limits where key=$1 and expires>now()', ['pause:' + host]))
        .rowCount ||
      !(await consume('source:' + host, 24, 60))
    )
      throw new SourceError('Cooling down')
    const response = await fetch(url, {
      cache: 'no-store',
      signal: AbortSignal.timeout(7000),
      redirect: 'error',
      headers: {
        'User-Agent': `GamePrice/1.0 (${process.env.CONTACT_EMAIL || 'PC price comparison'})`,
        Accept: 'application/json',
      },
    })
    if (response.status === 429 || response.status === 503) {
      await db.query(
        `insert into limits values ($1,1,now()+$2*interval '1 second') on conflict(key) do update set expires=greatest(limits.expires,excluded.expires)`,
        ['pause:' + host, retrySeconds(response.headers.get('retry-after'))],
      )
    }
    const emptyLookup =
      response.status === 404 && url.startsWith('https://www.cheapshark.com/api/1.0/games?ids=')
    if (!response.ok && !emptyLookup) throw new SourceError('HTTP ' + response.status)
    const raw = await response.json()
    if (emptyLookup && (!Array.isArray(raw) || raw.length))
      throw new SourceError('Unexpected lookup response')
    const data = schema.parse(raw)
    const pages = z.coerce
      .number()
      .int()
      .nonnegative()
      .parse(response.headers.get('x-total-page-count') || 1)
    const checked = new Date().toISOString()
    await db.query(
      `insert into api_cache values ($1,$2,$3) on conflict(key) do update set payload=excluded.payload,fetched=excluded.fetched`,
      [url, { data: raw, pages }, checked],
    )
    return { data, pages, checked, stale: false }
  } catch (e) {
    console.warn(
      'Source unavailable:',
      host,
      e instanceof z.ZodError ? e.issues[0] : e instanceof Error ? e.message : 'unknown',
    )
    if (age < 86400 * 3 && cached.success) return previous()
    throw new SourceError(host + ' unavailable')
  }
}
export function source<T>(url: string, schema: z.ZodType<T>, ttl = priceSeconds): Promise<Result<T>> {
  if (!pending.has(url))
    pending.set(
      url,
      request(url, schema, ttl).finally(() => pending.delete(url)),
    )
  return pending.get(url) as Promise<Result<T>>
}
