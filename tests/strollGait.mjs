import { chromium } from 'playwright-core'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { TILT_Y, TILT_Z } from '../cat3d/gl.ts'
import assert from 'node:assert/strict'

const sdk = readFileSync(createRequire(import.meta.url).resolve('@modelcontextprotocol/ext-apps/app-with-deps')).toString('base64')
const html = readFileSync('dist/official/pet.html', 'utf8').replace('@modelcontextprotocol/ext-apps', 'data:text/javascript;base64,' + sdk)
const b = await chromium.launch({ executablePath: process.env.CHROME_PATH, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] })
const page = await b.newPage({ viewport: { width: 96, height: 96 } })
await page.addInitScript(({ ty, tz }) => {
  try { window.__profile = JSON.parse(sessionStorage.getItem('__p') || 'null') } catch { window.__profile = null }
  window.__hostLeft = 100; window.__settledCount = 0;
  try { const cfg = JSON.parse(sessionStorage.getItem('__gcfg') || 'null'); if (cfg) { window.__reachK = { LF: 1, RF: 1, LH: 1, RH: 1 }; window.__c0 = cfg.c0 } } catch {}
  const _pm = window.postMessage;
  window.postMessage = function(m, t, ...r) { if (m && m.type === 'cindy:pet-position') { window.__hostLeft = m.left; if (m.settled) window.__settledCount++ } return _pm.call(this, m, t, ...r) };
  window.__mesh = null; window.__view = null;
  let pendingMesh = null, pendingView = null;
  const proto = WebGL2RenderingContext.prototype;
  const bs = proto.bufferSubData, u4 = proto.uniform4fv, gul = proto.getUniformLocation;
  const locNames = new WeakMap();
  proto.getUniformLocation = function(p, name) { const loc = gul.apply(this, arguments); if (loc) locNames.set(loc, name); return loc };
  proto.bufferSubData = function(target, off, data, srcOff, length) { pendingMesh = data.subarray(srcOff || 0, length ? (srcOff || 0) + length : undefined); return bs.apply(this, arguments) };
  proto.uniform4fv = function(loc, v) { if (locNames.get(loc) === 'uView') pendingView = Float32Array.from(v); return u4.apply(this, arguments) };
  proto.drawElements = function(mode, count) { if (count > 100 && pendingMesh) { window.__mesh = pendingMesh; window.__view = pendingView; pendingMesh = null } };
  proto.drawArrays = function() {};
  window.__q = []; window.__now = 1000000;
  performance.now = () => window.__now;
  window.requestAnimationFrame = cb => { window.__q.push(cb); return window.__q.length; };
  window.cancelAnimationFrame = () => {};
  window.addEventListener('message', ({ data }) => {
    if (!data || data.jsonrpc !== '2.0' || !data.method) return;
    const reply = result => window.postMessage({ jsonrpc: '2.0', id: data.id, result }, '*');
    if (data.method === 'ui/initialize') reply({ protocolVersion: data.params.protocolVersion, hostInfo: { name: 'p', version: '1' }, hostCapabilities: { serverTools: {} }, hostContext: { theme: 'light', uiLocale: 'zh-CN', cindy: { window: { visible: true, focused: true } } } });
    else if (data.method === 'tools/call') {
      const state = { value: window.__profile ?? {}, perch: { ratio: 0.3, at: 1700000000000 }, morning: 'today', lease: { active: true } };
      reply({ content: [{ type: 'text', text: JSON.stringify({ state }) }], structuredContent: { ok: true, state } });
    }
  });
  window.sendEv = ev => window.postMessage({ type: 'cindy:composer-pet', version: 1, event: ev }, '*');
  window.sendHostLayout = (left = 200) => { window.__hostLeft = left; window.sendEv({ kind: 'layout', width: 96, height: 96, left, maxLeft: 500, minDragLeft: 0, maxDragLeft: 600, minLift: -40, maxLift: 300, overhang: 24, composerHeight: 100, activity: 'idle', reducedMotion: false }); };
  window.stepPaws = (dt, n) => {
    const out = [];
    for (let i = 0; i < n; i++) {
      window.__now += dt;
      for (const cb of window.__q.splice(0)) cb(window.__now);
      const m = window.__mesh, v = window.__view, c = document.querySelector('canvas.cat3d');
      if (!m || !v || !c) continue;
      const dpr = c.width / Math.max(1, c.clientWidth), cr = c.getBoundingClientRect();
      const blocks = [];
      let runStart = -1, runLen = 0;
      for (let k = 0; k < m.length; k += 11) {
        if (m[k + 9] === 3 && m[k + 10] === 1) { if (runStart < 0) { runStart = k; runLen = 0 } runLen++ }
        else if (runStart >= 0) { if (runLen >= 100) blocks.push([runStart, runLen]); runStart = -1; runLen = 0 }
      }
      if (runStart >= 0 && runLen >= 100) blocks.push([runStart, runLen]);
      const paws = blocks.map(([st, cnt]) => {
        let sx = 0, sy = 0, n2 = 0;
        for (let j = 0; j < cnt; j += 5) {
          const k = st + j * 11, x = m[k], y = m[k + 1] * ty - m[k + 2] * tz;
          sx += cr.left + (x * v[0] + v[2] + 1) * 0.5 * (c.width / dpr);
          sy += cr.top + (1 - (y * v[1] + v[3])) * 0.5 * (c.height / dpr);
          n2++;
        }
        return [sx / n2 + window.__hostLeft, sy / n2];
      });
      out.push({ t: window.__now, hostLeft: window.__hostLeft, paws });
    }
    return out;
  };
}, { ty: TILT_Y, tz: TILT_Z })
await page.route('http://p.test/**', r => r.fulfill({ contentType: 'text/html', body: html }))
await page.goto('http://p.test/')

// Leg order in mesh blocks: [LF, LH, RF, RH] (verified from rig.ts build side loop front then hind).
const blockOrder = ['LF', 'LH', 'RF', 'RH']
const reachK = { LF: 1, RF: 1, LH: 1, RH: 1 }
let C0 = 0.31

async function measureOnce(catSize, dir) {
  await page.evaluate(profile => sessionStorage.setItem('__p', JSON.stringify(profile)), { pattern: 'point', fur: '#f1dfc2', eyes: '#5d88b5', collar: 'none', nickname: '', catSize: String(catSize), ruffSize: '100', ruffThick: '100', pet: 'cat' })
  await page.goto('http://p.test/?k=' + catSize + '&d=' + dir + '&r=' + Math.random())
  await page.evaluate(() => window.stepPaws(10, 30))
  await page.evaluate(() => window.sendHostLayout(200))
  await page.evaluate(() => window.stepPaws(40, 40))
  await page.evaluate(d => { window.__hostLeft = 200; window.sendEv({ kind: 'pointer', x: 43.116 + d * 160, y: 30, left: 200 }); window.sendEv({ kind: 'menu', id: 'stroll-now' }) }, dir)
  const frames = await page.evaluate(() => window.stepPaws(16.7, 1250))
  let start = 1
  while (start < frames.length - 1 && Math.abs(frames[start].hostLeft - 200) < 0.5) start++
  let apex = start
  for (let i = start + 1; i < frames.length; i++) if ((frames[i].hostLeft - frames[apex].hostLeft) * dir > 0) apex = i
  const t0 = frames[start].t, t1 = frames[apex].t
  const mid = frames.slice(start, apex + 1).filter(f => f.t > t0 + 300 && f.t < t1 - 220)
  const bodySpeed = Math.abs(frames[apex].hostLeft - frames[start].hostLeft) / (t1 - t0) // px/ms
  const res = {}
  for (let li = 0; li < 4; li++) {
    const key = blockOrder[li]
    const ys = mid.map(f => f.paws[li]?.[1] ?? 0), wx = mid.map(f => f.paws[li]?.[0] ?? 0)
    const maxY = Math.max(...ys), minY = Math.min(...ys)
    const inStance = ys.map(y => y >= maxY - (maxY - minY) * .2)
    let driftSum = 0, slideSum = 0, bouts = 0, maxAbsDrift = 0, cur = []
    const flush = () => {
      if (cur.length >= 14) {
        bouts++
        const d = (cur.at(-1).wx - cur[0].wx) * dir
        const dt = cur.at(-1).t - cur[0].t
        driftSum += d; slideSum += bodySpeed * dt
        maxAbsDrift = Math.max(maxAbsDrift, Math.max(...cur.map(c => c.wx)) - Math.min(...cur.map(c => c.wx)))
      }
      cur = []
    }
    for (let i = 0; i < mid.length; i++) { if (inStance[i]) cur.push({ wx: wx[i], t: mid[i].t }); else flush() }
    flush()
    res[key] = { avgDrift: bouts ? driftSum / bouts : 0, avgBody: bouts ? slideSum / bouts : 1, maxPP: maxAbsDrift, bouts, liftPx: maxY - minY }
  }
  return { bodySpeed, legs: res }
}

for (const cs of [100, 150]) for (const dir of [1, -1]) {
  const m = await measureOnce(cs, dir)
  for (const k of ['LF', 'RF', 'LH', 'RH']) {
    const l = m.legs[k]
    assert(l.bouts >= 2, `enough stance bouts for ${k} at ${cs}% dir ${dir} (got ${l.bouts})`)
    assert(Math.abs(l.avgDrift) < 1.5, `planted paw ${k} must not slide on ledge at ${cs}% dir ${dir}: mean drift ${l.avgDrift.toFixed(2)}px`)
    assert(l.maxPP < 2.2, `stance peak-to-peak slip bounded for ${k}: ${l.maxPP.toFixed(2)}px`)
    assert(l.liftPx > 4.5, `swing paw ${k} visibly lifts off ledge (got ${l.liftPx.toFixed(1)}px)`)
  }
}
// End position returns exactly to origin 200 with zero settled writes.
const endState = await page.evaluate(() => ({ left: window.__hostLeft, settled: window.__settledCount }))
assert(Math.abs(endState.left - 200) < 0.05, `stroll returns to exact origin (got ${endState.left})`)
assert.equal(endState.settled, 0, 'foot-coupled stroll never sends settled position messages')
console.log('PASS foot-coupled stroll: planted paws stay on ledge (drift < 1.5px), clear swing lift, exact origin, zero settled')
await b.close()
