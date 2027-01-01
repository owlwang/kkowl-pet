// Verifies catSize scaling in a 96×96 composerPet surface: grows around the paws, stays inside the canvas, and saves via menu.
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { createRequire } from 'node:module'
import { chromium } from 'playwright-core'
import { PNG } from 'pngjs'
import { spy } from './spy.mjs'

const root = resolve(import.meta.dirname, '..')
const sdk = readFileSync(createRequire(import.meta.url).resolve('@modelcontextprotocol/ext-apps/app-with-deps')).toString('base64')
const petHtml = readFileSync(resolve(root, 'dist/official/pet.html'), 'utf8')
  .replace('@modelcontextprotocol/ext-apps', () => 'data:text/javascript;base64,' + sdk)
  .replace('<head>', '<head><script>Date.prototype.getHours = () => 15</script>' + spy)

const cachedShell = `${process.env.HOME}/Library/Caches/ms-playwright/chromium_headless_shell-1260/chrome-headless-shell-mac-arm64/chrome-headless-shell`
const executablePath = process.env.CHROME_PATH || (existsSync(cachedShell) ? cachedShell : undefined)
const browser = await chromium.launch(executablePath ? { executablePath } : { headless: true })
try {
  const page = await browser.newPage({ viewport: { width: 920, height: 280 }, deviceScaleFactor: 2 })
  const profiles = [
    { fur: '#f1dfc2', eyes: '#5d88b5', pattern: 'point', collar: 'none', catSize: '80' },
    { fur: '#f1dfc2', eyes: '#5d88b5', pattern: 'point', collar: 'none', catSize: '100' },
    { fur: '#f1dfc2', eyes: '#5d88b5', pattern: 'point', collar: 'none', catSize: '150' },
  ]
  const writes = []
  await page.route('http://pet.test/**', route => {
    const url = new URL(route.request().url())
    if (url.pathname === '/') return route.fulfill({ contentType: 'text/html', body: `<!doctype html><meta charset="utf-8"><style>body{margin:0;background:#f5f0e6;font-family:-apple-system,"PingFang SC",sans-serif;color:#3a332e}#grid{display:flex;gap:22px;padding:20px}.card{width:280px;background:#faf8f4;border-radius:14px;padding:12px 0 16px;box-shadow:0 1px 4px rgba(60,40,20,.07);text-align:center}h4{margin:0 0 8px;font-size:15px}.stage{position:relative;width:96px;height:96px;margin:0 auto}.c{position:relative;width:96px;height:96px}.c i{position:absolute;left:-92px;right:-92px;bottom:24px;border-bottom:1px dashed #d4cec4;pointer-events:none}.fakebox{width:210px;height:38px;margin:0 auto;background:#fff;border:1px solid #ded9d0;border-radius:11px;box-sizing:border-box;padding:10px 12px;color:#a49d93;font-size:11px;text-align:left}iframe{border:0;position:absolute;inset:0;width:96px;height:96px;background:transparent}</style><div id=grid></div>` })
    const i = Number(url.searchParams.get('i'))
    return route.fulfill({ contentType: 'text/html; charset=utf-8', body: petHtml.replace('<head>', `<head><script>window.__i=${i}</script>`) })
  })
  await page.goto('http://pet.test/')
  await page.evaluate((profiles) => {
    window.frames_ = profiles.map((p, i) => {
      const box = document.createElement('div'); box.className = 'card'
      const labels = ['80%（缩小）', '100%（默认）', '150%（最大）']
      box.innerHTML = '<h4>' + labels[i] + '</h4><div class="stage"><div class="c"><i></i></div></div><div class="fakebox">输入消息…</div>'
      const cell = box.querySelector('.c')
      const f = document.createElement('iframe'); f.src = '/pet?i=' + i
      document.querySelector('#grid').append(box); cell.append(f); return f
    })
    window.profiles = profiles.map(p => ({ ...p }))
    window.writes = []
    window.shown = [0, 0, 0]
    window.layout = (i, left = 120) => frames_[i].contentWindow.postMessage({ type: 'cindy:composer-pet', version: 1, event: {
      kind: 'layout', width: 96, height: 96, overhang: 24, left, maxLeft: 500, minDragLeft: 0, maxDragLeft: 700,
      minLift: -30, maxLift: 400, composerHeight: 100, activity: 'idle', reducedMotion: false,
    } }, '*')
    window.addEventListener('message', ({ source, data }) => {
      const i = frames_.findIndex(f => f.contentWindow === source); if (i < 0) return
      const reply = result => source.postMessage({ jsonrpc: '2.0', id: data.id, result }, '*')
      if (data.method === 'ui/initialize') reply({ protocolVersion: data.params.protocolVersion, hostInfo: { name: 'test', version: '1' }, hostCapabilities: { serverTools: {} }, hostContext: { theme: 'light', locale: 'zh-CN', cindy: { window: { visible: true, focused: true } } } })
      else if (data.method === 'tools/call') {
        const a = data.params.arguments
        if (a.operation === 'update') { window.writes.push(a.patch); Object.assign(window.profiles[i], a.patch) }
        const state = { value: window.profiles[i], perch: { ratio: 120 / 500, at: Date.now() }, morning: 'today', lease: { active: true } }
        reply({ content: [{ type: 'text', text: JSON.stringify({ state }) }], structuredContent: { ok: true, state } })
      }
    })
  }, profiles)
  await page.waitForFunction(() => window.frames_.every(f => f.contentDocument && f.contentDocument.querySelector('.winter-mascot')))
  await page.waitForTimeout(800)
  await page.evaluate(() => window.frames_.forEach((_, i) => window.layout(i)))
  await page.waitForTimeout(1200)

  async function measure() {
    const boxes = await page.locator('.c').evaluateAll(els => els.map(e => { const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height } }))
    const shot = PNG.sync.read(await page.screenshot())
    return boxes.map(b => {
      let count = 0, minY = 1e9, maxY = -1
      const x0 = Math.round(b.x * 2), x1 = Math.round((b.x + b.w) * 2), y0 = Math.round(b.y * 2), y1 = Math.round((b.y + b.h) * 2)
      for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
        const k = (y * shot.width + x) * 4
        // exclude the card border (neutral #ddd) and dashed line: cat is brown/cream/blue with strong saturation or dark fill
        const r = shot.data[k], g = shot.data[k+1], bl = shot.data[k+2]
        const sat = Math.max(r, g, bl) - Math.min(r, g, bl)
        const isCat = (bl > r + 12) || (r > bl + 30) || (r < 120 && g < 110 && bl < 110)
        if (isCat && Math.abs(sat) >= 0) { count++; if (y - y0 < minY) minY = y - y0; if (y - y0 > maxY) maxY = y - y0 }
      }
      return { count, minY: minY / 2, maxY: maxY / 2 }
    })
  }

  const before = await measure()
  console.log('80/100/150 before:', before.map(m => ({ area: m.count, minY: m.minY, maxY: m.maxY })))
  assert(before[0].count < before[1].count && before[1].count < before[2].count, 'area should grow with catSize')
  assert(before[2].minY > 2, '150% cat must not touch the top canvas edge (no clipping)')
  const anchors = await page.locator('.c').evaluateAll(els => els.map(e => {
    const f = e.querySelector('iframe'), fr = f.getBoundingClientRect(), b = f.contentDocument.querySelector('.winter-mascot').getBoundingClientRect()
    return fr.bottom - b.bottom
  }))
  console.log('body bottom offsets from canvas bottom:', anchors)
  assert(anchors.every(v => Math.abs(v - anchors[1]) < .1), 'body bottom anchor offset must stay identical across sizes: ' + anchors.join(','))

  await page.screenshot({ path: resolve(root, 'previews/size-tiers.png') })
  // Right-click menu "size-up" on the 100% cat (index 1): 100 -> 110, persisted and applied immediately.
  await page.evaluate(() => {
    frames_[1].contentWindow.postMessage({ type: 'cindy:composer-pet', version: 1, event: { kind: 'menu', id: 'size-up' } }, '*')
  })
  await page.waitForTimeout(800)
  const afterMenu = await measure()
  const recorded = await page.evaluate(() => window.writes)
  assert(recorded.some(p => p.catSize === '110'), 'size-up menu must persist catSize=110: ' + JSON.stringify(recorded))
  assert(afterMenu[1].count > before[1].count, 'menu size-up should enlarge the cat immediately')

  await page.screenshot({ path: resolve(root, 'previews/cat-size-check.png') })
  // Repeated size-up must cap at 180% (new maximum).
  for (let i = 0; i < 12; i++) {
    await page.evaluate(() => frames_[1].contentWindow.postMessage({ type: 'cindy:composer-pet', version: 1, event: { kind: 'menu', id: 'size-up' } }, '*'))
    await page.waitForTimeout(120)
  }
  const finalSizes = await page.evaluate(() => window.writes.map(w => w.catSize).filter(Boolean).map(Number))
  assert(finalSizes.length > 0 && Math.max(...finalSizes) === 180 && finalSizes.every(v => v <= 180), 'size-up menu reaches and caps at 180%: ' + finalSizes.join(','))
  console.log('PASS catSize 80/100/150 area, no clipping, stable paws, size-up persistence and 180% cap')
} finally {
  await browser.close()
}
