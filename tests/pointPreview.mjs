// Renders the colorpoint preset in the real composer pet page and in the wardrobe, for visual checks.
import { mkdir, writeFile, readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { chromium } from 'playwright-core'
import { lab } from './cat3dLab.mjs'
import { initial, pointCoat } from '../profile.ts'

const root = resolve(import.meta.dirname, '..')
const out = resolve(root, 'previews')
await mkdir(out, { recursive: true })
const page_wait = ms => new Promise(r => setTimeout(r, ms))

const point = pointCoat
const cells = [
  { profile: point, dark: false },
  { profile: point, dark: true },
  { profile: { ...point, fur: '#858fa4' }, dark: false }, // blue point on cool grey fur
  { profile: { ...point, fur: '#e69a50' }, dark: false }, // flame point on ginger fur
  { profile: { ...point, collar: 'bell' }, dark: false }, // with a bell collar
  { profile: { ...point, ruffSize: '65', ruffThick: '60' }, dark: false },
  { profile: { ...point, ruffSize: '135', ruffThick: '145' }, dark: false },
]
const l = await lab(cells, { columns: 3, cell: 300, dpr: 2, clock: false })
try {
  const looks = [[44, 20], [44, 20], [44, 20], [44, 20], [62, 20], [44, 20]]
  for (let i = 0; i < cells.length; i++) {
    await l.send(i, { kind: 'pointer', x: looks[i][0], y: looks[i][1] })
  }
  await page_wait(900)
  for (let i = 0; i < cells.length; i++) {
    await l.send(i, { kind: 'pointer', x: looks[i][0] + 1.5, y: looks[i][1] })
  }
  await page_wait(500)
  await l.page.screenshot({ path: resolve(out, 'point-grid.png') })
  for (let i = 0; i < cells.length; i++) {
    const el = l.page.locator('.c').nth(i)
    await el.screenshot({ path: resolve(out, `point-cell-${i}.png`) })
  }
  if (l.errors.length || l.noise.length) console.warn('page noise:', l.errors, l.noise)
} finally {
  await l.browser.close()
}

// Wardrobe page in zh-CN, light and dark, wide and narrow.
const browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: 'chrome' })
try {
  for (const [scheme, width] of [['light', 760], ['dark', 760], ['light', 656], ['light', 320]]) {
    const page = await browser.newPage({ viewport: { width, height: 900 }, deviceScaleFactor: 2, colorScheme: scheme })
    await page.route('http://pet.test/**', async route => {
      const req = route.request(), path = new URL(req.url()).pathname
      if (path === '/app-context') return route.fulfill({ json: { context: { uiLocale: 'zh-CN' } } })
      if (path === '/kv') {
        if (req.method() === 'GET') return route.fulfill({ json: {} })
        return route.fulfill({ status: 204 })
      }
      if (['/settings.html', '/settings.js', '/settings.css'].includes(path)) {
        return route.fulfill({ path: resolve(root, 'dist/official', path.slice(1)) })
      }
      return route.abort()
    })
    await page.goto('http://pet.test/settings.html')
    await page.waitForSelector('fieldset:enabled')
    await page.waitForTimeout(1200)
    const cut = await page.evaluate(() => [...document.querySelectorAll('.card > span:last-child, .studio-page h2')]
      .filter(e => e.scrollWidth > e.clientWidth).map(e => e.textContent))
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)
    console.log(`wardrobe ${scheme} ${width}px: overflow=${overflow}, cut=[${cut.join(', ')}]`)
    await page.screenshot({ path: resolve(out, `wardrobe-${scheme}-${width}.png`), fullPage: true })
    await page.close()
  }
} finally {
  await browser.close()
}
console.log('previews written to', out)
