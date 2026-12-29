import { test, expect } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'
import { priceMs, spotlightMs } from '../lib/timing'

test('spotlight rotates, pauses and respects reduced motion; open pages refresh', async ({ page }) => {
  await page.clock.install()
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.goto('/')
  const hero = page.getByRole('region', { name: 'Featured deals' })
  const title = hero.locator('h1')
  const first = await title.innerText()
  const pause = hero.getByRole('button', { name: 'Pause featured deals' })
  const play = hero.getByRole('button', { name: 'Play featured deals' })
  await expect(pause).toBeVisible()
  // A stationary pointer on the artwork must not stop rotation.
  await hero.hover()
  const banners = page.getByRole('main').locator('.banner h2')
  await expect(banners).toHaveCount(2)
  const initialBanners = await banners.allTextContents()
  await expect(hero).toBeInViewport()
  await page.clock.fastForward(spotlightMs + 500)
  await expect(title).not.toHaveText(first)
  await pause.click()
  const second = await title.innerText()
  await page.clock.fastForward(spotlightMs + 500)
  await expect(title).toHaveText(second)
  await play.click()
  await page.clock.fastForward(spotlightMs + 500)
  await expect(title).not.toHaveText(second)
  await expect(banners).not.toHaveText(initialBanners)
  const displayed = await page
    .locator('main .hero h1 a, main .banner')
    .evaluateAll((links) => links.map((link) => link.getAttribute('href')))
  expect(new Set(displayed).size).toBe(3)
  await hero.getByRole('button', { name: 'Next featured deal' }).click()
  const manual = await title.innerText()
  await page.clock.fastForward(spotlightMs + 500)
  await expect(title).not.toHaveText(manual)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.reload()
  await expect(pause).toBeVisible()
  await expect(hero.locator('.art')).toHaveCSS('animation-name', 'none')
  const afterReload = await title.innerText()
  await page.clock.fastForward(spotlightMs + 500)
  await expect(title).not.toHaveText(afterReload)
  const refresh = page.waitForRequest(
    (req) => req.headers().rsc === '1' && new URL(req.url()).pathname === '/',
  )
  await page.clock.fastForward(priceMs)
  await refresh
  const reconnect = page.waitForRequest(
    (req) => req.headers().rsc === '1' && new URL(req.url()).pathname === '/',
  )
  await page.evaluate(() => window.dispatchEvent(new Event('online')))
  await reconnect
})

test.describe('spotlight controls on touchscreens', () => {
  test.use({ hasTouch: true, viewport: { width: 320, height: 740 } })

  test('arrows wrap, every dot selects its game and the timer restarts', async ({ page }) => {
    await page.clock.install()
    await page.goto('/')
    const hero = page.getByRole('region', { name: 'Featured deals' })
    const dots = hero.locator('.slides button[aria-pressed]')
    const previous = hero.getByRole('button', { name: 'Previous featured deal' })
    const next = hero.getByRole('button', { name: 'Next featured deal' })
    await expect(previous).toBeVisible()
    const count = await dots.count()
    expect(count).toBeGreaterThan(1)
    const check = async (i: number) => {
      await expect(dots.nth(i)).toHaveAttribute('aria-pressed', 'true')
      await expect(hero.locator('h1')).toHaveText((await dots.nth(i).getAttribute('title'))!)
      await expect(hero.locator('.primary')).toHaveAttribute(
        'href',
        (await hero.locator('h1 a').getAttribute('href'))!,
      )
    }
    await previous.tap()
    await check(count - 1)
    await next.tap()
    await check(0)
    for (let i = count - 1; i >= 0; i--) {
      await dots.nth(i).tap()
      await check(i)
    }
    await page.clock.fastForward(spotlightMs - 1000)
    await dots.first().tap()
    await page.clock.fastForward(1500)
    await check(0)
    await page.clock.fastForward(spotlightMs - 1000)
    await check(1)
  })
})

test('featured banners show distinct games and open the advertised comparison', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto('/')
  const hero = page.getByRole('region', { name: 'Featured deals' })
  const banners = page.locator('.banner')
  await expect(banners).toHaveCount(2)
  const links = await page
    .locator('.hero h1 a, .banner')
    .evaluateAll((nodes) => nodes.map((n) => n.getAttribute('href')))
  expect(new Set(links).size).toBe(3)
  for (const banner of await banners.all()) {
    await expect(banner.locator('strong')).toContainText('Rs.')
    await expect
      .poll(() => banner.locator('img').evaluate((i: HTMLImageElement) => i.naturalWidth))
      .toBeGreaterThan(0)
  }
  const title = await hero.locator('h1').innerText()
  await hero.getByRole('button', { name: 'Next featured deal' }).press('ArrowRight')
  await expect(hero.locator('h1')).not.toHaveText(title)
  await hero.getByRole('button', { name: 'Previous featured deal' }).press('ArrowLeft')
  await expect(hero.locator('h1')).toHaveText(title)
  await page.getByLabel('Display currency').selectOption('USD')
  await expect(banners.last().locator('strong')).toContainText('$')
  await page.setViewportSize({ width: 375, height: 812 })
  const destination = await banners.last().locator('h2').innerText()
  await banners.last().click()
  await expect(page).toHaveURL(/\/game\/\d+-/)
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(destination)
  await expect(page.locator('.offer').first()).toContainText('$')
  await page.reload()
  await page.getByRole('button', { name: 'Switch to light theme' }).click()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light')
  const history = page.getByRole('main').locator('.history')
  await expect(history).toHaveCount(1)
  await expect(history).toBeVisible()
  await expect(history).toContainText('Daily price changes')
  await expect(history.locator('.timeline time').first()).toHaveAttribute('datetime', /T/)
  expect(errors).toEqual([])
})

test('discover, compare, change currency and theme, save and trigger an alert', async ({
  page,
  browser,
}) => {
  await page.goto('/')
  const hero = page.getByRole('region', { name: 'Featured deals' })
  await expect(hero).toBeVisible()
  await expect
    .poll(() => hero.locator('img').evaluate((el: HTMLImageElement) => el.naturalWidth))
    .toBeGreaterThan(0)
  const first = await hero.locator('h1').innerText()
  await page.getByRole('button', { name: 'Next featured deal' }).click()
  await expect(hero.locator('h1')).not.toHaveText(first)
  await page.getByRole('button', { name: 'Previous featured deal' }).click()
  await page.getByLabel('Display currency').selectOption('USD')
  await expect(hero.locator('strong')).toContainText('$')
  await page.getByRole('button', { name: 'Switch to light theme' }).click()
  await page.reload()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light')
  await expect(hero.locator('strong')).toContainText('$')
  await page.getByLabel('Display currency').selectOption('NPR')
  await expect(hero.locator('strong')).toContainText('Rs.')
  await hero.getByRole('link', { name: 'Compare prices' }).click()
  await expect(page).toHaveURL(/\/game\/\d+-/)
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(first)
  await expect(page.locator('.offer').first()).toContainText('Rs.')
  await expect(page.locator('.offer a').first()).toHaveAttribute(
    'href',
    /^https:\/\/www.cheapshark.com\/redirect\?dealID=/,
  )
  await expect(page.getByRole('main').locator('.history')).toContainText('All-time low')
  await expect(page.locator('link[rel=canonical]')).toHaveAttribute('href', /\/game\/\d+-/)
  await page.locator('.save').click()
  await expect(page.locator('.save')).toHaveAttribute('aria-pressed', 'true')
  await page.getByText('Set price alert').click()
  await page.getByLabel('Target price').fill('100000')
  await page.getByRole('button', { name: 'Set alert', exact: true }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await page.getByRole('link', { name: /Price alerts/ }).click()
  await expect(page.locator('.line')).toContainText('Reached')
  await page.getByRole('button', { name: /Edit alert/ }).click()
  await page.getByText('Delete alert').click()
  await expect(page.getByText('No alerts set yet.')).toBeVisible()
  await page.getByRole('link', { name: 'Wishlist' }).click()
  await expect(page).toHaveURL(/\/wishlist$/)
  await expect(page.locator('.line')).toContainText(first)
  await page.reload()
  await expect(page.locator('.line')).toContainText(first)
  const isolated = await browser.newPage()
  await isolated.goto(new URL('/wishlist', page.url()).href)
  await expect(isolated.getByText('Your wishlist is empty.')).toBeVisible()
  await isolated.close()
  await page.locator('.save').click()
  await expect(page.getByText('Your wishlist is empty.')).toBeVisible()
})

test('search, combined filters, stores and empty results', async ({ page }) => {
  await page.goto('/')
  const name = await page.locator('h1').innerText()
  const search = page.getByLabel('Search games')
  await search.fill(name)
  await search.press('Enter')
  await expect(page).toHaveURL(/\/deals\?q=/)
  await expect(page.locator('h1')).toContainText(name)
  await expect(page.locator('.line').first()).toContainText(name)
  await page.getByRole('checkbox').check()
  await page.getByLabel('Steam reviews').selectOption('70')
  await page.getByLabel('Max price', { exact: true }).fill('100000')
  await page.getByRole('button', { name: 'Apply filters' }).click()
  await expect(page).toHaveURL(/sale=1/)
  await expect(page.locator('.line').first()).toContainText(name)
  await search.fill('zzqqwweerrttzzqqnonexistent')
  await search.press('Enter')
  await expect(page.getByText('No matching games')).toBeVisible()
  await page.goto('/stores')
  const store = page.locator('.stores a').first()
  const title = await store.innerText()
  await store.click()
  await expect(page.locator('h1')).toContainText(title.trim())
  await expect(page.locator('.line .store').first()).toContainText(title.trim())
})
test('responsive layout and accessibility', async ({ page }) => {
  await page.goto('/')
  await expect(page.locator('.card').first()).toBeVisible()
  for (const width of [320, 390, 600, 768, 1051, 1280, 1600]) {
    await page.setViewportSize({ width, height: 850 })
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy()
    await expect(page.getByRole('link', { name: 'Filters' })).toBeVisible()
    expect(
      await page.locator('.tabs').evaluate((node) => node.scrollWidth <= node.clientWidth),
    ).toBeTruthy()
  }
  const cards = page.locator('.card')
  if ((await cards.count()) > 5) {
    await expect(cards.locator('img.art')).toHaveCount(5)
    await page.getByRole('button', { name: 'Next games' }).click()
    await expect(cards.nth(5)).toBeInViewport()
    await expect
      .poll(() =>
        cards
          .nth(5)
          .locator('img.art')
          .evaluate((i: HTMLImageElement) => i.naturalWidth),
      )
      .toBeGreaterThan(0)
  }
  const result = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze()
  expect(
    result.violations.map((v) => [v.id, v.nodes.slice(0, 3).map((n) => [n.target, n.failureSummary])]),
  ).toEqual([])
})
