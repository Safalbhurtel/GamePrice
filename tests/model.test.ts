import test from 'node:test'
import assert from 'node:assert/strict'
import { artwork, money, saving, slug } from '../lib/model'
import { cents } from '../lib/providers'
import { retrySeconds } from '../lib/source'
import { allowImage } from '../lib/images'
import { filters, query } from '../lib/filter'

test('USD cents are exact, NPR rounded to paisa, zero preserved', () => {
  assert.equal(cents.parse('10.01'), 1001)
  assert.equal(cents.parse('0.00'), 0)
  for (const bad of ['2.221', '-20', '1e3', '', null]) assert.equal(cents.safeParse(bad).success, false)
  assert.equal(money(1001, 'USD'), '$10.01')
  assert.equal(money(1001, 'NPR', { rate: 130.5, date: '2026-01-02', stale: false }), 'Rs. 1,306.31')
  assert.equal(saving({ price: 0, retail: 0 }), 0)
  assert.equal(saving({ price: 0, retail: 10 }), 100)
})
test('IDs keep title collisions separate; path segments stay safe', () => {
  assert.equal(slug({ id: 11, title: 'A / B & C?' }), '11-a-b-c')
  assert.equal(slug({ id: 12, title: '☀' }), '12-pc')
})
test('untrusted filters are bounded; budget rounds up for upstream filtering', () => {
  const f = filters.parse({
    sort: 'Other',
    q: ' hello ',
    budget: '1500',
    page: '-4',
    store: '99;drop',
    rating: '95',
  })
  const { params, max } = query(f, 140)
  assert.equal(params.pageNumber, '0')
  assert.equal(params.storeID, undefined)
  assert.equal(params.upperPrice, '11')
  assert.equal(params.sortBy, 'ReviewCount')
  assert.equal(params.steamRating, '95')
  assert.equal(max, 150000)
})
test('Retry-After accepts seconds or HTTP dates', () => {
  assert.equal(retrySeconds('62'), 62)
  assert.equal(retrySeconds(null), 120)
  assert.equal(retrySeconds('bad'), 120)
  const value = retrySeconds(new Date(Date.now() + 60000).toUTCString())
  assert(value >= 59 && value <= 60)
})
test('images stay on supported HTTPS hosts', () => {
  const art = 'https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/'
  assert.equal(allowImage(art), art)
  for (const invalid of [
    'http://www.cheapshark.com/',
    'https://example.com/image',
    'data:text/html,hello',
    '',
  ])
    assert.equal(allowImage(invalid), '')
})
test('compact art preserves versioned Steam capsules for the same app only', () => {
  const base = 'https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/1/'
  const path = base + 'a'.repeat(40) + '/capsule_231x87.jpg'
  const game = { steam: 1, thumb: path + '?t=123' }
  assert.equal(artwork(game, 'compact'), path)
  assert.equal(artwork(game, 'header'), base + 'header.jpg')
  assert.equal(artwork({ ...game, thumb: path.replace('/1/', '/2/') }, 'compact'), base + 'header.jpg')
})
