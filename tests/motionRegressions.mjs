// Real pet.html regressions for choreography ownership and scaled drag physics.
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { createRequire } from 'node:module'
import { chromium } from 'playwright-core'
import { PNG } from 'pngjs'
import { lab } from './cat3dLab.mjs'
import { pounceFly } from '../cat3d/huntClips.ts'

const point = (catSize = '100') => ({ fur: '#f1dfc2', eyes: '#5d88b5', pattern: 'point', collar: 'none', catSize })
const reaction = (l, i) => l.inside(i, () => document.querySelector('.winter-mascot').dataset.reaction ?? null)

// A face stroke queues native lean → peek timers. An explicit hunt must own the whole
// sequence instead of being cleared by those stale callbacks or replaced by peek later.
{
  const l = await lab([{ profile: point() }], { columns: 1, live: true })
  try {
    await l.inside(0, () => {
      const body = document.querySelector('.winter-mascot')
      window.motionReactionLog = []
      new MutationObserver(() => window.motionReactionLog.push(body.dataset.reaction ?? null))
        .observe(body, { attributes: true, attributeFilter: ['data-reaction'] })
    })
    const p = await l.inside(0, () => { const b = document.querySelector('.winter-mascot'); return { left: b.offsetLeft, top: b.offsetTop } })
    await l.send(0, { kind: 'pointer', x: p.left + 10, y: p.top + 12, left: 100 })
    await l.page.waitForTimeout(75)
    await l.send(0, { kind: 'pointer', x: p.left + 15, y: p.top + 12, left: 100 })
    await l.page.evaluate(() => { window.posts[0].length = 0 })
    await l.send(0, { kind: 'menu', id: 'hunt-now' })
    await l.page.waitForTimeout(1200)
    assert.equal(await reaction(l, 0), 'custom', 'stale lean must not interrupt the hunt after 195 ms')
    await l.page.waitForTimeout(6800)
    const log = await l.inside(0, () => window.motionReactionLog)
    assert(!log.includes('lean') && !log.includes('peek'), 'stale native gestures must stay cancelled: ' + log.join(','))
    assert.equal(await l.page.evaluate(() => window.posts[0].length), 0, 'choreography must never move the surface')
    console.log('PASS stale lean/peek timers cannot interrupt or follow a manual hunt')
  } finally { await l.browser.close() }
}

// Changing species disposes the stage. The old cat hunt must stop at the same time,
// not resume its next clip on the new dog or fish after the next profile poll.
{
  const l = await lab([{ profile: point('150') }, { profile: point('150') }], { columns: 2, live: true })
  try {
    for (let i = 0; i < 2; i++) {
      await l.send(i, { kind: 'pointer', x: 200, y: 24, left: 100 })
      await l.page.evaluate(i => { window.posts[i].length = 0 }, i)
      await l.send(i, { kind: 'menu', id: 'hunt-now' })
    }
    await l.page.waitForTimeout(1100)
    await l.page.evaluate(() => {
      window.cells_[0].profile = { pet: 'dog', catSize: '150', dogName: '狗' }
      window.cells_[1].profile = { pet: 'fish', catSize: '150', fishName: '鱼' }
    })
    for (let i = 0; i < 2; i++) {
      await l.send(i, { kind: 'enter', x: 200, y: 24, left: 100 })
      // Profile changes arrive through the normal snapshot/poll path. Start the
      // assertion only once the new unscaled species is actually mounted.
      await l.page.waitForFunction(i => window.frames_[i].contentDocument.querySelector('.winter-mascot')?.offsetWidth === 38, i)
      await l.inside(i, () => {
        const body = document.querySelector('.winter-mascot')
        window.speciesReactionLog = []
        new MutationObserver(() => window.speciesReactionLog.push(body.dataset.reaction ?? null))
          .observe(body, { attributes: true, attributeFilter: ['data-reaction'] })
      })
    }
    await l.page.waitForTimeout(2600)
    for (let i = 0; i < 2; i++) {
      assert.equal(await l.inside(i, () => document.querySelector('.winter-mascot').offsetWidth), 38, 'new species must use unscaled body')
      const log = await l.inside(i, () => window.speciesReactionLog)
      for (const name of ['custom', 'caught', 'miss']) assert(!log.includes(name), `old cat hunt leaked into species ${i}: ${log.join(',')}`)
      assert.equal(await l.page.evaluate(i => window.posts[i].length, i), 0, 'species switch must not move the surface')
    }
    console.log('PASS changing to dog/fish stops the old cat hunt immediately')
  } finally { await l.browser.close() }
}

// Carry uses CSS host coordinates but body-local pivots. Both scruff and rotation
// pivots must scale with catSize, otherwise a stationary hold drifts sideways.
{
  const l = await lab([{ profile: point('80') }, { profile: point('100') }, { profile: point('150') }], { columns: 3, live: true })
  try {
    for (let i = 0; i < 3; i++) {
      const p = await l.inside(i, () => { const b = document.querySelector('.winter-mascot'); return { left: b.offsetLeft, top: b.offsetTop, k: b.getBoundingClientRect().width / 38 } })
      const x = p.left + 19 * p.k, y = p.top + 17 * p.k
      await l.send(i, { kind: 'dragstart', x, y, left: 100, lift: 0 })
      await l.send(i, { kind: 'drag', x, y, left: 180, lift: 60 })
    }
    await l.page.waitForTimeout(950)
    for (let i = 0; i < 3; i++) {
      const held = await l.inside(i, () => {
        const b = document.querySelector('.winter-mascot')
        const [x = 0, y = 0] = (b.style.translate || '0 0').split(' ').map(parseFloat)
        const [ox = 0, oy = 0] = b.style.transformOrigin.split(' ').map(parseFloat)
        return { x, y, ox, oy, held: b.hasAttribute('data-held') }
      })
      assert(held.held, 'cat must still be held')
      assert(Math.abs(held.x) < .2 && Math.abs(held.y) < .2, `stationary hold drifted at cell ${i}: ${JSON.stringify(held)}`)
      assert(Math.abs(held.ox - 50) < .2 && Math.abs(held.oy - 20) < .2, `scruff pivot must scale with body: ${JSON.stringify(held)}`)
    }
    for (let i = 0; i < 3; i++) {
      const p = await l.inside(i, () => { const b = document.querySelector('.winter-mascot'); return { left: b.offsetLeft, top: b.offsetTop, k: b.getBoundingClientRect().width / 38 } })
      await l.send(i, { kind: 'drag', x: p.left + 19 * p.k, y: p.top + 17 * p.k, left: 180, lift: 60 })
      await l.send(i, { kind: 'drop', left: 180, lift: 60 })
    }
    await l.page.waitForTimeout(2400)
    assert.deepEqual(await l.page.evaluate(() => window.state.map(s => s.left)), [180, 180, 180])
    const settled = await l.page.evaluate(() => window.posts.map(ps => ps.filter(p => p.settled).map(p => p.left)))
    assert.deepEqual(settled, [[180], [180], [180]], 'every size must save exactly one settled landing')
    console.log('PASS 80/100/150 stationary hold has zero drift and drops at the chosen perch')
  } finally { await l.browser.close() }
}

// Pounce leaps higher with gathered hind legs and stretched forepaws. On larger cat sizes
// (150%) the hop tapers so ear tips never clip the 96px canvas top; surface never moves.
{
  const clip = pounceFly()
  assert(clip.pose.some(([, name]) => name === 'leap'), 'pounce flight uses the tucked leap pose')
  assert(clip.hop[0][2] > 22, 'base pounce hop is higher than the original 22')

  const req = createRequire(import.meta.url)
  const sdk = readFileSync(req.resolve('@modelcontextprotocol/ext-apps/app-with-deps')).toString('base64')
  const petHtml = readFileSync(resolve(import.meta.dirname, '../dist/official/pet.html'), 'utf8')
    .replace('@modelcontextprotocol/ext-apps', () => 'data:text/javascript;base64,' + sdk)
    .replace('<head>', '<head><script>Date.prototype.getHours=()=>11</script>')
  const cachedShell = `${process.env.HOME}/Library/Caches/ms-playwright/chromium_headless_shell-1260/chrome-headless-shell-mac-arm64/chrome-headless-shell`
  const executablePath = process.env.CHROME_PATH || (existsSync(cachedShell) ? cachedShell : undefined)
  const browser = await chromium.launch(executablePath ? { executablePath } : { headless: true })
  const bodyBounds = buf => {
    const p = PNG.sync.read(buf)
    let minY = 1e9, maxY = -1
    for (let y = 0; y < p.height; y++) for (let x = 0; x < p.width; x++) {
      // alpha > 120 excludes the faint ground shadow left behind on the ledge
      if (p.data[(y * p.width + x) * 4 + 3] > 120) { if (y < minY) minY = y; if (y > maxY) maxY = y }
    }
    const k = 96 / p.width
    return { minY: minY * k, maxY: maxY * k }
  }
  try {
    const page = await browser.newPage({ viewport: { width: 700, height: 200 }, deviceScaleFactor: 2 })
    await page.clock.install({ time: 1_800_000_000_000 })
    await page.route('http://pet.test/**', route => {
      const url = new URL(route.request().url())
      if (url.pathname === '/') return route.fulfill({ contentType: 'text/html', body: '<!doctype html><meta charset="utf-8"><style>html,body{margin:0;background:transparent}iframe{border:0;position:absolute;width:96px;height:96px;background:transparent}</style><div id="w"></div>' })
      return route.fulfill({ contentType: 'text/html; charset=utf-8', body: petHtml })
    })
    await page.goto('http://pet.test/')
    await page.evaluate(() => {
      window.profiles = [80, 100, 150].map(s => ({ fur: '#f1dfc2', eyes: '#5d88b5', pattern: 'point', collar: 'none', nickname: '', catSize: String(s), pet: 'cat' }))
      window.frames_ = []
      window.send = (i, event) => window.frames_[i].contentWindow.postMessage({ type: 'cindy:composer-pet', version: 1, event }, '*')
      window.posts = [0, 0, 0]
      window.addEventListener('message', ({ source, data }) => {
        const i = window.frames_.findIndex(f => f.contentWindow === source)
        if (i < 0) return
        const reply = result => source.postMessage({ jsonrpc: '2.0', id: data.id, result }, '*')
        if (data.method === 'ui/initialize') reply({ protocolVersion: data.params.protocolVersion, hostInfo: { name: 'test', version: '1' }, hostCapabilities: { serverTools: {} }, hostContext: { theme: 'light', locale: 'zh-CN', cindy: { window: { visible: true, focused: true } } } })
        else if (data.method === 'tools/call') {
          const state = { value: window.profiles[i], perch: { ratio: 0.2, at: 1700000000000 }, morning: 'today', lease: { active: true } }
          reply({ content: [{ type: 'text', text: JSON.stringify({ state }) }], structuredContent: { ok: true, state } })
        } else if (data.type === 'cindy:pet-position') window.posts[i]++
      })
      window.profiles.forEach((_, i) => {
        const f = document.createElement('iframe')
        f.id = 'cell' + i; f.src = '/pet?i=' + i
        f.style.left = `${i * 180 + 20}px`; f.style.top = '40px'
        document.getElementById('w').append(f)
        window.frames_.push(f)
      })
    })
    await page.clock.runFor(300)
    await page.waitForFunction(() => window.frames_.every(f => f.contentDocument?.querySelector('canvas.cat3d')))
    await page.clock.runFor(800)
    for (let i = 0; i < 3; i++) await page.evaluate(i => window.send(i, { kind: 'layout', width: 96, height: 96, overhang: 24, left: 100, maxLeft: 500, minDragLeft: 0, maxDragLeft: 700, minLift: -30, maxLift: 400, composerHeight: 100, activity: 'idle', reducedMotion: false }), i)
    await page.clock.runFor(2000)
    for (let i = 0; i < 3; i++) await page.evaluate(i => window.send(i, { kind: 'leave' }), i)
    await page.clock.runFor(1500)
    await page.clock.pauseAt(1_800_000_060_000)

    const rest = []
    for (let i = 0; i < 3; i++) rest.push(bodyBounds(await page.locator('#cell' + i).screenshot({ omitBackground: true })))
    for (let i = 0; i < 3; i++) await page.evaluate(i => { window.send(i, { kind: 'pointer', x: 260, y: 24, left: 100 }); window.send(i, { kind: 'menu', id: 'hunt-now' }) }, i)
    await page.clock.runFor(1600) // stalk 900 + wiggle 760 = 1660 ms, start just before take-off
    const stats = [80, 100, 150].map((size, i) => ({ size, rest: rest[i], minClearance: 1e9, minBottom: 1e9 }))
    for (let off = 0; off <= 560; off += 20) {
      if (off > 0) await page.clock.runFor(20)
      for (let i = 0; i < 3; i++) {
        const b = bodyBounds(await page.locator('#cell' + i).screenshot({ omitBackground: true }))
        stats[i].minClearance = Math.min(stats[i].minClearance, b.minY)
        stats[i].minBottom = Math.min(stats[i].minBottom, b.maxY)
      }
    }
    for (const s of stats) {
      assert(s.minClearance >= 3, `size ${s.size} ears must not clip canvas top (got ${s.minClearance.toFixed(1)}px)`)
      const lift = s.rest.maxY - s.minBottom
      assert(lift >= 22, `size ${s.size} body lift ${lift.toFixed(1)}px should exceed original ~18px low hop`)
    }
    assert.deepEqual(await page.evaluate(() => window.posts), [0, 0, 0], 'higher pounce must never move surface position')
    console.log('PASS higher pounce body lift and no ear clipping across 80/100/150%', stats.map(s => `${s.size}%: lift ${(s.rest.maxY - s.minBottom).toFixed(1)}px / clearance ${s.minClearance.toFixed(1)}px`).join(', '))
  } finally { await browser.close() }
}
