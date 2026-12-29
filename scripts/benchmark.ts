import { chromium } from '@playwright/test'
import { strict as assert } from 'node:assert'

const base = process.env.TEST_URL || 'http://127.0.0.1:3100'
function median(values: number[]) {
  return Math.round(values.toSorted((a, b) => a - b)[Math.floor(values.length / 2)])
}

async function benchmark() {
  const browser = await chromium.launch({ channel: process.platform === 'win32' ? 'msedge' : undefined })
  try {
    const timings = []
    let game = ''
    for (let run = 0; run < 6; run++) {
      const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
      const sizes: Promise<number>[] = []
      page.on('requestfinished', (req) => {
        if (req.resourceType() === 'image') sizes.push(req.sizes().then((s) => s.responseBodySize))
      })
      await page.goto(base, { waitUntil: 'domcontentloaded' })
      const hero = page.getByRole('region', { name: 'Featured deals' })
      await hero.waitFor()
      await page.locator('.card').nth(4).waitFor()
      const ready = await page.evaluate(async () => {
        const images = [
          document.querySelector<HTMLImageElement>('.hero img')!,
          ...document.querySelectorAll<HTMLImageElement>('.banner img'),
          ...Array.from(document.querySelectorAll<HTMLImageElement>('.card .art')).slice(0, 5),
        ]
        if (images.length !== 8) throw Error('Expected hero, two banners and five cards')
        await Promise.all(images.map((i) => i.decode()))
        return Math.round(performance.now())
      })
      await page.waitForLoadState('load')
      const load = await page.evaluate(() =>
        Math.round(
          (performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming).loadEventEnd,
        ),
      )
      const bytes = (await Promise.all(sizes)).reduce((a, b) => a + b, 0)
      game = (await hero.locator('h1 a').getAttribute('href'))!
      const title = await hero.locator('h1').innerText()
      const input = page.getByLabel('Search games')
      await input.fill(title)
      const start = performance.now()
      await input.press('Enter')
      await page.locator('main:has(.filters) .line').first().waitFor()
      const search = Math.round(performance.now() - start)
      assert.equal(new URL(page.url()).searchParams.get('q'), title)
      assert((await page.locator('h1').innerText()).includes(title))
      timings.push({ ready, load, bytes, search })
      await page.close()
    }
    console.table(timings)
    const repeats = timings.slice(1)
    console.log(
      'Fresh browsers, warm server, median of 5',
      Object.fromEntries(
        (Object.keys(timings[0]) as (keyof (typeof timings)[number])[]).map((k) => [
          k,
          median(repeats.map((r) => r[k])),
        ]),
      ),
    )
    for (const [path, marker] of [
      ['/', 'Compare prices'],
      ['/deals', 'class="line"'],
      [game, 'Store prices'],
    ]) {
      const times = []
      let bytes = 0
      for (let i = 0; i < 24; i++) {
        const start = performance.now()
        const r = await fetch(base + path)
        const html = await r.text()
        assert(r.ok && html.includes(marker), `Missing ${marker}`)
        if (i >= 3) times.push(performance.now() - start)
        bytes = Buffer.byteLength(html)
      }
      console.log(path, { medianMs: median(times), htmlBytes: bytes })
    }
  } finally {
    await browser.close()
  }
}
benchmark().catch((e) => {
  console.error(e)
  process.exitCode = 1
})
