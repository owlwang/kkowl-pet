// End-to-end pounce-to-pointer verification on real pet.html behind a host that mirrors composerPetSurface.ts:
// wind-up in place -> ballistic non-settled lunge onto mouse X -> stays at landing spot across polls/layouts.
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { createRequire } from 'node:module'
import { chromium } from 'playwright-core'

const req = createRequire(import.meta.url)
const sdk = readFileSync(req.resolve('@modelcontextprotocol/ext-apps/app-with-deps')).toString('base64')
const petHtml = readFileSync(resolve(import.meta.dirname, '../dist/official/pet.html'), 'utf8')
  .replace('@modelcontextprotocol/ext-apps', () => 'data:text/javascript;base64,' + sdk)
  .replace('<head>', '<head><script>Date.prototype.getHours=()=>12</script>')

const cachedShell = `${process.env.HOME}/Library/Caches/ms-playwright/chromium_headless_shell-1260/chrome-headless-shell-mac-arm64/chrome-headless-shell`
const executablePath = process.env.CHROME_PATH || (existsSync(cachedShell) ? cachedShell : undefined)
const browser = await chromium.launch(executablePath ? { executablePath } : { headless: true })

try {
  const page = await browser.newPage({ viewport: { width: 900, height: 220 }, deviceScaleFactor: 1 })
  page.on('pageerror', e => { throw e })
  await page.route('http://pet.test/**', route => {
    const url = new URL(route.request().url())
    if (url.pathname === '/') return route.fulfill({ contentType: 'text/html', body: `<!doctype html><meta charset="utf-8"><style>html,body{margin:0;background:#f4f1ea}#stage{position:relative;width:820px;height:120px;margin-top:24px}iframe{border:0;position:absolute;width:96px;height:96px;background:transparent}</style><div id="stage"></div>` })
    return route.fulfill({ contentType: 'text/html; charset=utf-8', body: petHtml })
  })
  await page.goto('http://pet.test/')
  await page.evaluate(() => {
    const maxLeft = 620
    window.h = { left: 100, ratio: 100 / maxLeft, maxLeft, moveReq: null, frame: 0 }
    window.perchSaved = { ratio: 100 / maxLeft, at: 1700000000000 }
    window.posPosts = []
    window.landToolCalls = 0
    window.landMsgs = 0

    window.emitLayout = () => {
      const f = document.getElementById('f')
      f.contentWindow.postMessage({ type: 'cindy:composer-pet', version: 1, event: {
        kind: 'layout', width: 96, height: 96, overhang: 24, left: window.h.left, lift: 0, maxLeft,
        minDragLeft: -60, maxDragLeft: maxLeft + 60, minLift: -30, maxLift: 400, composerHeight: 100,
        activity: 'idle', reducedMotion: false,
      } }, '*')
    }
    window.hostMove = (x, y) => {
      window.h.left = Math.max(0, Math.min(maxLeft, x))
      window.h.ratio = window.h.left / maxLeft
      const f = document.getElementById('f')
      f.style.left = (20 + window.h.left) + 'px'
    }
    window.sendEvent = event => document.getElementById('f').contentWindow.postMessage({ type: 'cindy:composer-pet', version: 1, event }, '*')

    window.addEventListener('message', ({ source, data }) => {
      if (source !== document.getElementById('f')?.contentWindow) return
      if (data.type === 'cindy:pet-position') {
        window.posPosts.push({ left: data.left, settled: !!data.settled, t: performance.now() })
        window.h.moveReq = { left: data.left, lift: data.lift || 0, settled: !!data.settled }
        if (!window.h.frame) window.h.frame = requestAnimationFrame(() => {
          window.h.frame = 0
          const r = window.h.moveReq
          if (!r) return
          window.h.moveReq = null
          window.hostMove(r.left, r.lift)
          if (r.settled) { window.landMsgs++; window.sendEvent({ kind: 'land', left: window.h.left }) }
        })
        return
      }
      if (data.method === 'ui/initialize') {
        source.postMessage({ jsonrpc: '2.0', id: data.id, result: { protocolVersion: data.params.protocolVersion, hostInfo: { name: 'test', version: '1' }, hostCapabilities: { serverTools: {} }, hostContext: { theme: 'light', locale: 'zh-CN', cindy: { window: { visible: true, focused: true } } } } }, '*')
      } else if (data.method === 'tools/call') {
        const a = data.params.arguments
        if (a.operation === 'land') window.landToolCalls++
        const state = {
          value: { fur: '#f1dfc2', eyes: '#5d88b5', pattern: 'point', collar: 'none', catSize: '100', pet: 'cat' },
          perch: window.perchSaved, morning: 'today', lease: { active: true },
        }
        source.postMessage({ jsonrpc: '2.0', id: data.id, result: { content: [{ type: 'text', text: JSON.stringify({ state }) }], structuredContent: { ok: true, state } } }, '*')
      }
    })

    const f = document.createElement('iframe')
    f.id = 'f'; f.src = '/pet?i=0'; f.style.left = '120px'; f.style.top = '24px'
    document.getElementById('stage').append(f)
  })
  await page.waitForFunction(() => document.getElementById('f').contentDocument?.querySelector('canvas.cat3d'))
  await page.waitForTimeout(800)
  await page.evaluate(() => window.emitLayout())
  await page.waitForTimeout(1500)

  // Right-side mouse 180px from paws. Origin left = 100.
  await page.evaluate(() => {
    window.posPosts.length = 0
    window.emitLayout()
    window.sendEvent({ kind: 'pointer', x: 43.116 + 180, y: 30, left: window.h.left })
    window.sendEvent({ kind: 'menu', id: 'hunt-now' })
  })
  // Wind-up (0..1700ms) must never move position.
  for (let i = 0; i < 17; i++) {
    await page.waitForTimeout(100)
    const l = await page.evaluate(() => window.h.left)
    assert(Math.abs(l - 100) < 0.01, `wind-up stays in place at sample ${i} (left=${l})`)
  }
  // Capture airborne lunge frames.
  await page.evaluate(() => { window.__lungeTrace = [] })
  for (let i = 0; i < 30; i++) {
    await page.waitForTimeout(20)
    await page.evaluate(() => window.__lungeTrace.push(window.h.left))
  }
  const lungeTrace = await page.evaluate(() => window.__lungeTrace)
  assert(lungeTrace.some(l => l > 110), 'cat actually travels horizontally toward mouse during lunge')
  let maxStep = 0
  for (let i = 1; i < lungeTrace.length; i++) maxStep = Math.max(maxStep, Math.abs(lungeTrace[i] - lungeTrace[i - 1]))
  assert(maxStep < 18, `lunge position movement is smooth, not teleport (max 20ms step ${maxStep.toFixed(2)}px)`)

  // Wait until hunting choreography finishes at landing spot.
  await page.waitForFunction(() => !document.getElementById('f').contentDocument.querySelector('.winter-mascot').dataset.reaction, null, { timeout: 20_000 })
  await page.waitForTimeout(1200)
  const landedLeft = await page.evaluate(() => window.h.left)
  assert(Math.abs(landedLeft - 280) < 3, `cat landed right at mouse paws target (~280, got ${landedLeft.toFixed(2)})`)

  // Stay at mouse landing spot for 8s across multiple layout events and background snapshot polls.
  for (let i = 0; i < 4; i++) {
    await page.waitForTimeout(2000)
    await page.evaluate(() => window.emitLayout())
  }
  const stableLeft = await page.evaluate(() => window.h.left)
  assert(Math.abs(stableLeft - landedLeft) < 0.2, `stays at mouse landing spot for 8s (no pull-back to saved perch): ${landedLeft.toFixed(2)} -> ${stableLeft.toFixed(2)}`)

  const audit = await page.evaluate(() => ({
    settled: window.posPosts.filter(p => p.settled).length,
    landToolCalls: window.landToolCalls,
    landMsgs: window.landMsgs,
    perchAt: window.perchSaved.at,
  }))
  assert.equal(audit.settled, 0, 'no settled position messages during lunge')
  assert.equal(audit.landToolCalls, 0, 'no backend land tool calls')
  assert.equal(audit.landMsgs, 0, 'no host land events')
  assert.equal(audit.perchAt, 1700000000000, 'saved perch record untouched')
  console.log(`PASS pounce-to-pointer: in-place wind-up, smooth lunge (max 20ms step ${maxStep.toFixed(2)}px) to ${landedLeft.toFixed(1)}px, stable 8s, zero settled/land`)
} finally {
  await browser.close()
}
