// Cookie-only settings / wardrobe page as the official package ships it, on an isolated origin.
import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import { resolve } from 'node:path'
import { spy } from './spy.mjs'
import { readFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { lookOf } from '../cat3d/look.ts'
import { pointCoat } from '../profile.ts'

const root = resolve(import.meta.dirname, '..'), dir = resolve(root, 'dist/official')
const locales = JSON.parse(await readFile(resolve(root, 'locales.json'), 'utf8'))
const browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: 'chrome' })
const errors = []

async function open({ locale = 'zh-CN', width = 760, height = 620, webgl = true, data = {} } = {}) {
  const page = await browser.newPage({ viewport: { width, height } }), state = { data: { ...data }, writes: 0, lastPatch: null }
  page.on('pageerror', e => errors.push(e.message))
  page.on('console', m => { if (['error', 'warning'].includes(m.type()) && !/GL Driver Message/.test(m.text())) errors.push(m.text()) })
  await page.addInitScript(spy.replace(/<.?script>/g, ''))
  await page.addInitScript(() => { Date.prototype.getHours = () => 15 })
  await page.addInitScript(webgl => {
    window.contexts = 0
    const get = HTMLCanvasElement.prototype.getContext, known = new WeakSet()
    HTMLCanvasElement.prototype.getContext = function (type, ...rest) {
      if (type === 'webgl2' && !known.has(this)) { known.add(this); window.contexts++ }
      return get.call(this, type, ...rest)
    }
    if (!webgl) window.noWebGL(true)
  }, webgl)
  await page.route('http://pet.test/**', r => {
    const req = r.request(), path = new URL(req.url()).pathname
    if (path === '/app-context') return r.fulfill({ json: { context: { uiLocale: locale } } })
    if (path === '/kv') {
      if (req.method() === 'GET') return r.fulfill({ json: state.data })
      state.data = req.postDataJSON(); state.writes++
      return r.fulfill({ status: 204 })
    }
    return ['/settings.html', '/settings.css', '/settings.js'].includes(path) ? r.fulfill({ path: resolve(dir, path.slice(1)) }) : r.abort()
  })
  await page.goto('http://pet.test/settings.html'); await page.waitForSelector('fieldset:enabled'); await page.waitForTimeout(500)
  return { page, state }
}
const draws = page => page.evaluate(() => window.draws)
const slider = (page, label) => page.getByRole('slider', { name: label, exact: true })

try {
  // Colorpoint look is always uPattern 5 regardless of fur tint.
  assert.equal(lookOf({ ...pointCoat, fur: '#e69a50' }, false).coat.uPattern, 5)
  assert.equal(lookOf(pointCoat, false).coat.uPattern, 5)

  const { page, state } = await open()
  assert.equal(await page.evaluate(() => window.contexts), 1, 'one WebGL context for the single live cat preview (no still cards)')
  assert.equal(await page.locator('canvas.cat3d').count(), 1)
  assert.equal(await page.locator('canvas.still').count(), 0)
  assert.equal(await page.locator('[data-absent]').count(), 0)
  assert.equal(await page.getByRole('button', { name: '小狗', exact: true }).count(), 0)
  assert.equal(await page.getByRole('button', { name: '小鱼', exact: true }).count(), 0)
  assert.equal(await page.getByRole('button', { name: '虎斑', exact: true }).count(), 0)
  assert.equal(await page.locator('fieldset [role=slider]').count(), 6, 'catSize + bodyLength + ruff + pupil + stroll sliders')
  assert.deepEqual(await page.locator('fieldset [role=slider]').evaluateAll(els => els.map(e => e.getAttribute('aria-valuenow'))), ['100', '100', '100', '100', '100', '140'])
  for (const el of await page.locator('fieldset [role=slider]').all()) assert((await el.getAttribute('aria-label'))?.trim())
  await page.screenshot({ path: resolve(root, 'previews/wardrobe-060-default.png'), fullPage: true })

  // Turning changes the picture, is not a tap, and hides the hint.
  const stage = page.locator('.landscape'), box = await stage.boundingBox(), x = box.x + box.width / 2, y = box.y + box.height * .55
  const before = await stage.screenshot()
  await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x + 110, y + 3, { steps: 10 }); await page.waitForTimeout(120); await page.mouse.up()
  await page.waitForTimeout(700)
  assert(!before.equals(await stage.screenshot()))
  assert.equal(await page.locator('.hint').isVisible(), false)

  // Lifted and back down cleanly.
  const lift = () => page.locator('.portrait').evaluate(el => parseFloat(el.style.marginBottom) || 0)
  await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x, y - 90, { steps: 10 }); await page.waitForTimeout(200)
  assert(await lift() > 30)
  await page.mouse.up()
  await page.waitForFunction(() => !parseFloat(document.querySelector('.portrait').style.marginBottom), null, { timeout: 4000 })

  // Ruff sliders update the draft and live 3D preview immediately without writing KV; Save persists and reload keeps values.
  await page.mouse.move(2, 2)
  await page.waitForTimeout(600)
  const catCanvas = page.locator('canvas.cat3d')
  const ruffBefore = await catCanvas.screenshot()
  const rs = slider(page, '围脖大小'), rt = slider(page, '毛的厚度'), cs = slider(page, '尺寸'), ps = slider(page, '瞳孔大小'), sd = slider(page, '踱步距离')
  await rs.focus(); await page.keyboard.press('Home')
  for (let i = 0; i < 6; i++) await page.keyboard.press('ArrowRight') // 50 + 6*5 = 80
  await rt.focus(); await page.keyboard.press('End') // 150
  await cs.focus(); await page.keyboard.press('ArrowRight'); await page.keyboard.press('ArrowRight') // 110
  await ps.focus(); await page.keyboard.press('End') // pupilSize 200
  await slider(page, '身长').focus()
  for (let i = 0; i < 4; i++) await page.keyboard.press('ArrowRight') // bodyLength 100 -> 120
  await sd.focus(); await page.keyboard.press('Home')
  for (let i = 0; i < 8; i++) await page.keyboard.press('ArrowRight') // strollDist 40 + 8*10 = 120
  await page.waitForTimeout(500)
  assert.equal(await rs.getAttribute('aria-valuenow'), '80')
  assert.equal(await rt.getAttribute('aria-valuenow'), '150')
  assert.equal(await cs.getAttribute('aria-valuenow'), '110')
  assert.equal(await page.locator('.size-control[data-field=ruffSize] .size-value').textContent(), '80%')
  assert.equal(await page.locator('.size-control[data-field=ruffThick] .size-value').textContent(), '150%')
  assert.equal(await ps.getAttribute('aria-valuenow'), '200')
  assert.equal(await sd.getAttribute('aria-valuenow'), '120')
  assert.equal(await page.locator('.size-control[data-field=pupilSize] .size-value').textContent(), '200%')
  assert.equal(await page.locator('.size-control[data-field=strollDist] .size-value').textContent(), '120px')
  assert.equal(state.writes, 0, 'dragging sliders only edits the draft until Save')
  assert(!ruffBefore.equals(await catCanvas.screenshot()), 'live cat preview repaints with new ruff size / thickness')
  await page.screenshot({ path: resolve(root, 'previews/wardrobe-060-adjusted.png'), fullPage: true })

  await page.locator('[type=submit]').click()
  await page.waitForFunction(() => true)
  await page.waitForTimeout(350)
  assert.equal(state.writes, 1, 'one KV write on save')
  assert.equal(state.data.ruffSize, '80')
  assert.equal(state.data.ruffThick, '150')
  assert.equal(state.data.catSize, '110')
  assert.equal(state.data.pupilSize, '200')
  assert.equal(state.data.strollDist, '120')
  assert.equal(state.data.bodyLength, '120')
  await page.reload(); await page.waitForSelector('fieldset:enabled'); await page.waitForTimeout(300)
  assert.deepEqual(await page.locator('fieldset [role=slider]').evaluateAll(els => els.map(e => e.getAttribute('aria-valuenow'))), ['110', '120', '80', '150', '200', '120'], 'saved ruff and size settings survive reload')
  await page.close(); console.log('sliders & persistence OK')

  // Legacy dog / tabby KV data opens as Cookie and never exposes other species.
  const legacy = await open({ data: { pet: 'dog', pattern: 'tabby', dogName: '豆豆', dogEars: 'long' } })
  assert.equal(await legacy.page.locator('canvas.cat3d').count(), 1)
  assert.equal(await legacy.page.getByRole('button', { name: '小狗', exact: true }).count(), 0)
  assert.deepEqual(await legacy.page.locator('fieldset [role=slider]').evaluateAll(els => els.map(e => e.getAttribute('aria-valuenow'))), ['100', '100', '100', '100', '100', '140'])
  await legacy.page.getByRole('button', { name: '铃铛', exact: true }).click()
  await slider(legacy.page, '毛的厚度').focus(); await legacy.page.keyboard.press('ArrowRight')
  await legacy.page.locator('[type=submit]').click(); await legacy.page.waitForTimeout(350)
  assert.equal(legacy.state.writes, 1)
  assert.equal(legacy.state.data.collar, 'bell')
  assert.equal(legacy.state.data.ruffThick, '105')
  // storage.write merges patch onto existing KV keys, so legacy keys may remain in KV, but value returned to UI is colorpoint-only.
  assert.equal(legacy.state.data.pet, 'dog') // raw KV untouched fields preserved; profile() normalizes on every read
  await legacy.page.reload(); await legacy.page.waitForSelector('fieldset:enabled'); await legacy.page.waitForTimeout(300)
  assert.equal(await legacy.page.locator('canvas.cat3d').count(), 1, 'still Cookie after reload with legacy keys in KV')
  await legacy.page.close(); console.log('legacy KV migration OK')

  // Between interactions it rests, and in a hidden page it never paints.
  const idlePage = (await open()).page
  await idlePage.mouse.move(1, 1)
  let still = false
  for (let i = 0; i < 40 && !still; i++) { const n = await draws(idlePage); await idlePage.waitForTimeout(400); still = await draws(idlePage) === n }
  assert(still, 'never comes to rest')
  await idlePage.evaluate(() => { Object.defineProperty(document, 'visibilityState', { value: 'hidden' }); Object.defineProperty(document, 'hidden', { value: true }); document.dispatchEvent(new Event('visibilitychange')) })
  await idlePage.waitForTimeout(100)
  const n = await draws(idlePage); await idlePage.waitForTimeout(1500); assert.equal(await draws(idlePage), n, 'paints while hidden')
  await idlePage.close(); console.log('idle OK')

  // WebGL context loss and restore keeps Cookie colorpoint coat and current draft.
  const reset = await open()
  await slider(reset.page, '毛的厚度').focus(); await reset.page.keyboard.press('ArrowLeft') // 95
  await reset.page.evaluate(() => window.lose()); await reset.page.waitForTimeout(300)
  await reset.page.evaluate(() => window.restore()); await reset.page.waitForTimeout(500)
  assert.equal(await reset.page.evaluate(() => window.drawn.uPattern[0]), 5); assert.equal(await reset.page.locator('[data-absent]').count(), 0)
  assert.equal(await slider(reset.page, '毛的厚度').getAttribute('aria-valuenow'), '95', 'draft survives WebGL restore')
  await reset.page.close(); console.log('reset OK')

  // Without WebGL there is no cat canvas, but sliders and name still edit and save.
  for (const width of [760, 320]) {
    const { page, state } = await open({ webgl: false, width, height: 800 })
    assert.equal(await page.locator('canvas.cat3d').count(), 0)
    await page.fill('#nickname', 'Cookie二号')
    await slider(page, '围脖大小').focus(); await page.keyboard.press('End')
    await page.locator('[type=submit]').click(); await page.waitForTimeout(350)
    assert.equal(state.writes, 1)
    assert.equal(state.data.nickname, 'Cookie二号')
    assert.equal(state.data.ruffSize, '150')
    await page.screenshot({ path: resolve(root, `previews/wardrobe-060-nowebgl-${width}.png`) }); await page.close()
  }
  console.log('no WebGL OK')

  // The chat right-click menu view (wardrobe.html behind an MCP Apps host).
  const sdk = await readFile(createRequire(import.meta.url).resolve('@modelcontextprotocol/ext-apps/app-with-deps'), 'base64')
  const html = (await readFile(resolve(dir, 'wardrobe.html'), 'utf8')).replace('@modelcontextprotocol/ext-apps', () => 'data:text/javascript;base64,' + sdk)
  const host = await browser.newPage({ viewport: { width: 760, height: 660 } })
  host.on('pageerror', e => errors.push(e.message))
  await host.route('http://pet.test/**', r => new URL(r.request().url()).pathname === '/wardrobe.html' ? r.fulfill({ contentType: 'text/html', body: html })
    : r.fulfill({ contentType: 'text/html', body: `<body style="margin:0"><script>
      let value = { ruffSize: '110' }; window.calls = []
      addEventListener('message', ({ data, source }) => {
        if (data?.method === 'ui/notifications/size-changed') window.size = data.params
        if (data?.id === undefined || !data.method) return
        let result = {}
        if (data.method === 'ui/initialize') result = { protocolVersion: data.params.protocolVersion, hostInfo: { name: 'test', version: '1' }, hostCapabilities: { serverTools: {} }, hostContext: { theme: 'dark', locale: 'zh-CN' } }
        if (data.method === 'tools/call') {
          const args = data.params.arguments; window.calls.push(args)
          if (args.operation === 'update') value = { ...value, ...args.patch }
          result = { content: [], structuredContent: { ok: true, state: { value } } }
        }
        source.postMessage({ jsonrpc: '2.0', id: data.id, result }, '*')
      })</script><iframe src="/wardrobe.html" style="border:0;width:100%;height:650px"></iframe>` }))
  await host.goto('http://pet.test/'); const view = host.frameLocator('iframe')
  await view.locator('fieldset:enabled').waitFor({ timeout: 5000 })
  await view.locator('canvas.cat3d').waitFor()
  assert.equal(await view.getByRole('slider', { name: '围脖大小' }).getAttribute('aria-valuenow'), '110')
  await view.getByRole('slider', { name: '围脖大小' }).focus(); await view.getByRole('slider', { name: '围脖大小' }).press('ArrowRight') // 115
  await view.locator('#nickname').fill('Cookie')
  await view.locator('[type=submit]').click(); await host.waitForTimeout(400)
  const updates = (await host.evaluate(() => window.calls)).filter(c => c.operation === 'update')
  assert.equal(updates.length, 1)
  assert.equal(updates[0].patch.ruffSize, '115')
  assert.equal(updates[0].patch.nickname, 'Cookie')
  assert.equal(updates[0].patch.pet, undefined, 'never sends species patches')
  await host.screenshot({ path: resolve(root, 'previews/wardrobe-060-view.png') }); await host.close()
  console.log('view OK')

  for (const locale of Object.keys(locales)) for (const [width, height] of [[656, 620], [320, 760]]) {
    const { page } = await open({ locale, width, height })
    assert.equal(await page.locator('h1').textContent(), locales[locale].ui.pageTitle)
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${locale} ${width} overflows`)
    const cut = await page.evaluate(() => [...document.querySelectorAll('.studio-page h2')].filter(e => e.scrollWidth > e.clientWidth).map(e => e.textContent))
    assert.deepEqual(cut, [], `${locale} ${width} section labels must not clip`)
    await page.close()
  }
  assert.deepEqual(errors, [])
  console.log('PASS wardrobe3d (Cookie-only + adjustable ruff)')
} finally { await browser.close() }
