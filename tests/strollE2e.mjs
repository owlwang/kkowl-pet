// End-to-end stroll verification on real pet.html behind a host that mirrors composerPetSurface.ts
// (RAF-applied non-settled positions update host ratio; layout & 2.5s snapshot polls keep flowing).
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
  const page = await browser.newPage({ viewport: { width: 900, height: 220 }, deviceScaleFactor: 2 })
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
    window.trace = []

    window.emitLayout = (more = {}) => {
      const f = document.getElementById('f')
      f.contentWindow.postMessage({ type: 'cindy:composer-pet', version: 1, event: {
        kind: 'layout', width: 96, height: 96, overhang: 24, left: window.h.left, lift: 0, maxLeft,
        minDragLeft: -60, maxDragLeft: maxLeft + 60, minLift: -30, maxLift: 400, composerHeight: 100,
        activity: 'idle', reducedMotion: false, ...more,
      } }, '*')
    }
    window.hostMove = (x, y) => {
      window.h.left = Math.max(0, Math.min(maxLeft, x))
      window.h.ratio = window.h.left / maxLeft
      const f = document.getElementById('f')
      f.style.left = (20 + window.h.left) + 'px'
    }
    window.hostLand = () => {
      window.h.moveReq = null
      window.hostMove(window.h.left, 0)
      window.landMsgs++
      window.sendEvent({ kind: 'land', left: window.h.left })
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
          window.hostMove(r.left, r.lift)
          if (r.settled) window.hostLand()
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
    window.traceTimer = setInterval(() => {
      window.trace.push({ t: performance.now(), left: window.h.left, ratioLeft: window.h.ratio * maxLeft })
    }, 40)
  })
  await page.waitForFunction(() => document.getElementById('f').contentDocument?.querySelector('canvas.cat3d'))
  await page.waitForTimeout(700)
  await page.evaluate(() => window.emitLayout())
  await page.waitForTimeout(1500)

  // Trigger stroll toward mouse on right via right-click menu item "stroll-now"
  await page.evaluate(() => {
    window.posPosts.length = 0
    window.sendEvent({ kind: 'pointer', x: 280, y: 24, left: 100 })
    window.sendEvent({ kind: 'menu', id: 'stroll-now' })
  })
  // Sample mid-walk layout events (e.g. window resize / status updates) during the stroll
  for (let i = 0; i < 6; i++) {
    await page.waitForTimeout(1300)
    if (i % 2 === 1) await page.evaluate(() => window.emitLayout())
  }
  // Wait until surface position stops changing and returns to origin (poll)
  await page.waitForFunction(() => {
    const f = document.getElementById('f')
    return !f.contentDocument.querySelector('.winter-mascot').dataset.reaction
  }, null, { timeout: 20_000 })
  await page.waitForTimeout(1200)

  const afterStroll = await page.evaluate(() => ({
    h: { ...window.h },
    settledPosts: window.posPosts.filter(p => p.settled).length,
    landToolCalls: window.landToolCalls,
    landMsgs: window.landMsgs,
    perchSaved: window.perchSaved,
    trace: window.trace.map(t => ({ t: t.t, left: t.left })),
    postsLen: window.posPosts.length,
  }))
  assert(afterStroll.trace.length > 50, 'trace collected')
  const maxL = Math.max(...afterStroll.trace.map(t => t.left)), minL = Math.min(...afterStroll.trace.map(t => t.left))
  assert(maxL > 165, `cat should amble rightward toward mouse (min ${minL.toFixed(1)}, max ${maxL.toFixed(1)})`)
  assert(maxL <= afterStroll.h.maxLeft && minL >= 0, 'stroll stays within ledge bounds')
  assert.equal(afterStroll.settledPosts, 0, 'stroll never sends settled position (no land / save)')
  assert.equal(afterStroll.landToolCalls, 0, 'backend perch land never called')
  assert.equal(afterStroll.landMsgs, 0, 'host land() never emitted')
  assert.equal(afterStroll.perchSaved.at, 1700000000000, 'saved perch unchanged')
  assert(Math.abs(afterStroll.h.left - 100) < .05, `ends back at originLeft 100 (got ${afterStroll.h.left})`)
  assert(Math.abs(afterStroll.h.ratio * afterStroll.h.maxLeft - 100) < .05, 'host ratio also back at origin')

  // Verify no position jump / snap-back throughout trace (samples every 40 ms)
  let maxJump = 0
  for (let i = 1; i < afterStroll.trace.length; i++) maxJump = Math.max(maxJump, Math.abs(afterStroll.trace[i].left - afterStroll.trace[i - 1].left))
  assert(maxJump < 8, `no position jump/flash during stroll (max 40ms step ${maxJump.toFixed(2)}px)`)

  // Stay stable at origin for 8 more seconds across multiple 2.5s snapshot polls and layout events
  for (let i = 0; i < 4; i++) { await page.waitForTimeout(2000); await page.evaluate(() => window.emitLayout()) }
  const stableLeft = await page.evaluate(() => window.h.left)
  assert(Math.abs(stableLeft - 100) < .05, `no delayed restore after 8s of polls (left=${stableLeft})`)

  // Touch interruption mid-stroll: position posts must stop immediately
  await page.evaluate(() => {
    window.posPosts.length = 0
    window.sendEvent({ kind: 'pointer', x: 280, y: 24, left: window.h.left })
    window.sendEvent({ kind: 'menu', id: 'stroll-now' })
  })
  await page.waitForTimeout(1700)
  const beforeDown = await page.evaluate(() => window.posPosts.length)
  await page.evaluate(() => window.sendEvent({ kind: 'down', x: 40, y: 40, left: window.h.left }))
  await page.waitForTimeout(120) // allow cross-window postMessage delivery of 'down' before counting strict zero
  const afterDelivery = await page.evaluate(() => window.posPosts.length)
  await page.waitForTimeout(1500)
  const strictAdded = await page.evaluate((base) => window.posPosts.length - base, afterDelivery)
  const tailPosts = afterDelivery - beforeDown
  assert.equal(strictAdded, 0, `after touch interrupt is processed, zero further position posts (got ${strictAdded})`)
  assert(tailPosts <= 2, `at most one in-flight frame may land during cross-window message delivery (got ${tailPosts})`)
  await page.evaluate(() => window.sendEvent({ kind: 'cancel' }))

  await page.evaluate(() => clearInterval(window.traceTimer))
  console.log(`PASS stroll round-trip toward mouse, smooth (max 40ms step ${maxJump.toFixed(2)}px), origin preserved, zero settled/land, touch interrupt clean`)
} finally {
  await browser.close()
}
