import test from 'node:test'
import assert from 'node:assert/strict'
import { stalkLock, wiggleReady, strollWalk } from '../cat3d/huntClips.ts'
import { DUTY_FRAC, SWING_FRAC, STROLL_BASE_TURN, DEFAULT_C_PER_MODEL_Z, strollTurnMid, legSample, planStroll, strollProgress, strollPhase } from '../cat3d/walkGait.ts'

test('pre-pounce rump motion is slow and gentle, never 8Hz high-amplitude shaking', () => {
  const w = wiggleReady()
  assert(w.wag, 'wiggle has hip sway')
  assert(w.wag.hz <= 2.5, `wiggle frequency must be calm (got ${w.wag.hz}Hz)`)
  assert(w.wag.power <= 6, `wiggle hip sway amplitude must be modest (got ${w.wag.power})`)
  assert(w.ms >= 900, 'deliberate wiggle duration')
  const s = stalkLock()
  assert(!s.swish || s.swish.hz <= 2.5, 'stalk wind-up must not buzz hip joints at high frequency')
})

test('gait stance curve is linear and planted (zero lift), swing curve is continuous and lifts', () => {
  const reach = 18, lift = 12, off = .25, eps = 1e-6
  const uStanceStart = (off + SWING_FRAC) % 1
  const a = legSample(uStanceStart - eps, off, reach, lift), b = legSample(uStanceStart + eps, off, reach, lift)
  assert(Math.abs(a.fwd - b.fwd) < 1e-3 && Math.abs(a.lift - b.lift) < 1e-3, 'swing->stance continuous')
  const uWrap = off % 1
  const c = legSample(uWrap - eps, off, reach, lift), d = legSample(uWrap + eps, off, reach, lift)
  assert(Math.abs(c.fwd - d.fwd) < 1e-3 && Math.abs(c.lift - d.lift) < 1e-3, 'stance->swing continuous')

  let prevPhase = null, prevFwd = 0
  for (let u = SWING_FRAC + .01; u < .99; u += .05) {
    const phase = off + u, s = legSample(phase, off, reach, lift)
    assert.equal(s.lift, 0, 'no paw lift during stance')
    if (prevPhase !== null) {
      const slope = (s.fwd - prevFwd) / (phase - prevPhase)
      assert(Math.abs(slope - (-2 * reach / DUTY_FRAC)) < 1e-6, `constant stance slope (got ${slope})`)
    }
    prevPhase = phase; prevFwd = s.fwd
  }
  const mid = legSample(off + SWING_FRAC * .5, off, reach, lift)
  assert(mid.lift > lift * .9, 'peak swing lift reached mid-swing')
})

test('shared stride phase ties ledge position to gait cycles with exact closure', () => {
  assert.equal(strollProgress(0), 0)
  assert(Math.abs(strollProgress(1) - 1) < 1e-9)
  for (let u = 0; u < .99; u += .05) assert(strollProgress(u + .01) > strollProgress(u), 'phase strictly advances')

  for (const [delta, k, compact] of [[40, 1, 1], [140, 1.5, 1], [400, 1.8, .8], [80, 1.5, 1]]) {
    const plan = planStroll(delta, k, compact)
    const c = DEFAULT_C_PER_MODEL_Z * k * (Math.sin(strollTurnMid(compact) * Math.PI / 180) / Math.sin(STROLL_BASE_TURN * Math.PI / 180))
    // Exact zero-slip closure holds for ANY distance, including long 400px walks (cycles never clamped off ratio).
    assert(Math.abs(plan.cycles * (2 * plan.reach / DUTY_FRAC) * c - delta) < 1e-9, `exact closure for ${delta}px`)
    assert(plan.reach >= 14.9 && plan.reach <= 23.1, `natural bounded reach on long walks (${plan.reach.toFixed(1)})`)
    const period = plan.dur / plan.cycles
    assert(period >= 730 && period <= 980, `comfortable gait period ${period.toFixed(0)}ms`)
    assert(Math.abs(strollPhase(1, plan) - plan.cycles) < 1e-9)
  }
  const plan = planStroll(80, 1.5, 1), clip = strollWalk(plan, 30, 38, 1)
  assert.equal(clip.ms, plan.dur)
  assert(clip.paw && clip.foot && clip.paw.length > 40, 'dense stride beat samples')
})
