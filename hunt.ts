// The cat's own hunting, stretching and occasional ledge-stroll choreography.
// Hunts and stretches stay in place. A stroll walks a short way toward the mouse and strolls back
// to its exact starting spot using non-settled position updates (saved perch is never overwritten).
// Pure timeline driven by advance(dtMs) so behaviour is deterministic and testable.
import type { Clip } from './cat3d/clips.ts'
import type { Reaction } from './cat3d/reactions.ts'
import { batPrey, deepStretch, landHold, pounceFly, stalkLock, strollLook, strollPause, strollSettle, strollWalk, wiggleReady } from './cat3d/huntClips.ts'
import { planStroll, strollProgress } from './cat3d/walkGait.ts'

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v))
/** Quintic smootherstep: zero first and second derivative at both ends -> silky start and settle. */
const smootherstep = (u: number) => { const t = clamp(u, 0, 1); return t * t * t * (t * (t * 6 - 15) + 10) }
/** Smooth trapezoidal speed profile (soft ramp up, long constant-pace middle, soft ramp down) as a position fraction curve. */
function paceCurve(ramp = .18): (u: number) => number {
  const N = 256, table = new Float64Array(N + 1)
  let acc = 0
  const vel = (u: number) => {
    const s = (x: number) => { const t = clamp(x, 0, 1); return t * t * (3 - 2 * t) }
    return u < ramp ? s(u / ramp) : u > 1 - ramp ? s((1 - u) / ramp) : 1
  }
  for (let i = 1; i <= N; i++) { acc += (vel((i - 1) / N) + vel(i / N)) * .5; table[i] = acc }
  for (let i = 0; i <= N; i++) table[i] /= acc
  return (u: number) => {
    const x = clamp(u, 0, 1) * N, i = Math.min(N - 1, Math.floor(x)), f = x - i
    return table[i]! + (table[i + 1]! - table[i]!) * f
  }
}

export type HuntDeps = {
  random(): number
  /** True only when the cat is idle: visible, lease held, task idle, not typing recently, not busy. */
  isIdle(): boolean
  /** Explicit right-click gate: visible cat, motion allowed, not carried. */
  canManual(): boolean
  /** Mouse X offset relative to the cat's paws in px (positive = right of cat); null if pointer left chat area. */
  pointerOffsetX(): number | null
  /** Last known mouse offset relative to paws, kept briefly after leaving chat, for manual play. */
  lastOffsetX(): number | null
  /** Feed the live pointer position to the 3D stage so head and body turn toward the mouse. */
  aimAtPointer(): void
  /** Optional size-aware scale for pounce hop height so big cats do not clip the canvas top. */
  hopScale?(): number
  /** Current catSize multiplier (catSize/100, e.g. 1.5 at 150%) for size-adaptive compact framing. */
  catScale?(): number
  /** User-configured stroll distance in px toward the mouse direction (default 140). */
  strollDist?(): number
  /** Current resting left on the ledge and the ledge bounds it may stroll within (px). */
  surface(): { left: number, minLeft: number, maxLeft: number }
  /** Post a non-settled ledge position (host moves the surface and updates its ratio; perch is not saved). */
  moveTo(left: number): void
  playClip(clip: Clip, side: number): void
  playReaction(name: Reaction, side: number): void
  stopMotion(): void
}

type Step = { dur: number, frame?: (u: number) => void, followPointer?: boolean }
type StageFactory = () => Step

export function createHunt(deps: HuntDeps, options: {
  firstWaitMs?: number
  minWaitMs?: number
  maxWaitMs?: number
  minAutoDist?: number
  maxAutoDist?: number
  autoStretchChance?: number
  autoStrollChance?: number
} = {}) {
  const minWait = options.minWaitMs ?? 26_000, maxWait = options.maxWaitMs ?? 48_000
  const minAutoDist = options.minAutoDist ?? 42, maxAutoDist = options.maxAutoDist ?? 380
  const stretchChance = options.autoStretchChance ?? 0.6, strollChance = options.autoStrollChance ?? 0.32
  let running = false, manualMode = false
  let waitMs = options.firstWaitMs ?? (16_000 + deps.random() * 12_000)
  let steps: StageFactory[] = [], index = 0, dur = 1, elapsed = 0
  let playSequence: string | null = null, dir = 1, lastOffset = 0
  let currentFrame: ((u: number) => void) | undefined, currentFollow = true

  function rand(a: number, b: number) { return a + (b - a) * deps.random() }
  function scheduleNext(ms?: number) { waitMs = ms ?? rand(minWait, maxWait) }

  function beginStep() {
    if (index >= steps.length) { complete(); return }
    elapsed = 0
    const s = steps[index]!()
    dur = Math.max(1, s.dur)
    currentFrame = s.frame
    currentFollow = s.followPointer !== false
    currentFrame?.(0)
  }

  function complete() {
    running = false
    playSequence = null
    currentFrame = undefined
    deps.stopMotion()
    scheduleNext()
  }

  function interrupt(kind: 'typing' | 'touch' | 'task' | 'hidden' | 'lost') {
    if (!running) return
    running = false
    playSequence = null
    currentFrame = undefined
    deps.stopMotion()
    scheduleNext(kind === 'touch' ? 18_000 + rand(0, 10_000) : 22_000 + rand(0, 14_000))
  }

  function compactFactor() {
    const k = deps.catScale?.() ?? 1
    return k <= 1.5 ? 1 : Math.max(.5, Math.pow(1.5 / k, 1.15))
  }

  function startStretch() {
    running = true
    manualMode = true
    playSequence = 'stretch'
    currentFrame = undefined
    const side = deps.random() < .5 ? 1 : -1
    steps = [() => {
      deps.playClip(deepStretch(compactFactor()), side)
      return { dur: 3000 }
    }]
    index = 0
    beginStep()
  }

  /** Short graceful amble toward the mouse, a curious pause, then back to the exact starting spot. */
  function startStroll(manual: boolean): boolean {
    const s0 = deps.surface()
    const originLeft = s0.left
    const known = deps.pointerOffsetX() ?? deps.lastOffsetX()
    let off = known ?? (deps.random() < .5 ? -1 : 1) * 140
    if (Math.abs(off) < 20) off = (off >= 0 ? 1 : -1) * 80
    const walkDir = off >= 0 ? 1 : -1
    const wantDist = Math.max(40, deps.strollDist?.() ?? 140)
    const targetLeft = clamp(originLeft + walkDir * wantDist, s0.minLeft, s0.maxLeft)
    const dOut = targetLeft - originLeft
    if (Math.abs(dOut) < 22) return false
    const dBack = originLeft - targetLeft
    const backDir = dBack >= 0 ? 1 : -1
    const compact = compactFactor()
    const kSize = deps.catScale?.() ?? 1
    const planOut = planStroll(dOut, kSize, compact), planBack = planStroll(dBack, kSize, compact)
    running = true
    manualMode = manual
    playSequence = 'stroll'
    steps = [
      // 1. Notice the mouse and stand up on four legs facing its direction (no position change yet).
      () => { deps.playClip(strollLook(520), walkDir); return { dur: 520, followPointer: true } },
      // 2. Foot-driven amble toward the mouse: ledge advance integrates the exact stride phase of the legs.
      () => {
        const clip = strollWalk(planOut, 30, 38, compact)
        deps.playClip(clip, walkDir)
        return { dur: planOut.dur, followPointer: false, frame(u) { deps.moveTo(originLeft + dOut * strollProgress(u)) } }
      },
      // 3. Pause in place to sniff and look at the mouse.
      () => { deps.playClip(strollPause(1500), walkDir); return { dur: 1500, followPointer: true } },
      // 4. Turn and amble back with the same foot-driven gait to the exact starting spot.
      () => {
        const clip = strollWalk(planBack, -30, -38, compact)
        deps.playClip(clip, backDir)
        return { dur: planBack.dur, followPointer: false, frame(u) { deps.moveTo(targetLeft + dBack * strollProgress(u)) } }
      },
      // 5. Softly settle back onto haunches at the exact original spot before handing back control.
      () => { deps.playClip(strollSettle(560, -18), backDir); return { dur: 560, followPointer: false } },
    ]
    index = 0
    beginStep()
    return true
  }

  function start(manual: boolean) {
    running = true
    manualMode = manual
    playSequence = null
    currentFrame = undefined
    const known = deps.pointerOffsetX() ?? deps.lastOffsetX()
    let targetOffset = known ?? (deps.random() < .5 ? -1 : 1) * 110
    if (manual && Math.abs(targetOffset) < 24) targetOffset = targetOffset >= 0 ? 48 : -48
    dir = targetOffset >= 0 ? 1 : -1
    lastOffset = targetOffset
    const offsetNow = () => deps.pointerOffsetX() ?? lastOffset

    steps = [
      // 1. Stare and crouch in place.
      () => { deps.playClip(stalkLock(), dir); return { dur: 900 } },
      // 2. Slow weight-shift sway in place (no high-frequency rump vibration).
      () => { deps.playClip(wiggleReady(), dir); return { dur: 960 } },
      // 3. Bluff (auto only, 20%): lick paw instead of pouncing; otherwise pounce in place.
      () => {
        if (!manualMode && deps.random() < .2) {
          playSequence = 'bluff'
          deps.playReaction('lick', dir)
          return { dur: 1840 }
        }
        const off = offsetNow()
        lastOffset = off
        dir = off >= 0 ? 1 : -1
        deps.playClip(pounceFly(deps.hopScale?.() ?? 1, compactFactor()), dir)
        // Real pounce: wind-up stayed in place; only the airborne bound carries the cat onto the mouse's ledge spot.
        const s0 = deps.surface(), startL = s0.left
        const rawDx = clamp(off ?? dir * 90, -260, 260)
        const nudged = Math.abs(rawDx) < 12 ? dir * 12 : rawDx
        const targetL = clamp(startL + nudged, s0.minLeft, s0.maxLeft), dLunge = targetL - startL
        const dur = 560
        return {
          dur,
          frame(u: number) {
            if (Math.abs(dLunge) < .05) return
            const e = u * dur, flyT = clamp((e - 30) / 420, 0, 1)
            deps.moveTo(startL + dLunge * flyT)
          },
        }
      },
      // 4. Land and see if prey is still under our paws (offset < 82px from where we sit).
      () => {
        if (playSequence === 'bluff') return { dur: 10 }
        deps.playClip(landHold(), dir)
        return { dur: 520 }
      },
      () => {
        if (playSequence === 'bluff') return { dur: 10 }
        const off = deps.pointerOffsetX()
        const caught = off !== null && Math.abs(off) < 82
        if (caught) {
          playSequence = 'caught'
          deps.playReaction('caught', dir)
          return { dur: 1410 }
        }
        playSequence = manualMode ? 'manual-miss' : 'miss'
        deps.playReaction('miss', dir)
        return { dur: 1410 }
      },
      () => {
        if (playSequence === 'caught') { deps.playClip(batPrey(0), dir); return { dur: 780 } }
        if (playSequence === 'bluff') return { dur: 10 }
        const stillAround = deps.pointerOffsetX() !== null
        const sideNow = (deps.pointerOffsetX() ?? lastOffset) >= 0 ? 1 : -1
        deps.playReaction(stillAround ? 'curious' : 'lick', sideNow)
        return { dur: stillAround ? 1530 : 1840 }
      },
      () => {
        if (playSequence === 'caught') { deps.playClip(batPrey(1), dir); return { dur: 780 } }
        return { dur: 10 }
      },
      () => {
        if (playSequence === 'caught' || playSequence === 'miss' || playSequence === 'manual-miss') {
          deps.playReaction('lick', dir)
          return { dur: 1840 }
        }
        return { dur: 10 }
      },
    ]
    index = 0
    beginStep()
  }

  return {
    get running() { return running },
    get sequence() { return playSequence },
    advance(dtMs: number) {
      if (dtMs <= 0 || !Number.isFinite(dtMs)) return
      if (!running) {
        waitMs -= dtMs
        if (waitMs > 0) return
        if (!deps.isIdle()) { scheduleNext(rand(9_000, 15_000)); return }
        const off = deps.pointerOffsetX(), absOff = off === null ? -1 : Math.abs(off)
        const canPounce = off !== null && absOff >= minAutoDist && absOff <= maxAutoDist
        const canStroll = off !== null && absOff >= 55 && absOff <= 420
        if (canStroll && deps.random() < strollChance && startStroll(false)) return
        if (canPounce && deps.random() >= stretchChance) { start(false); return }
        startStretch()
        return
      }
      if (currentFollow) deps.aimAtPointer()
      let remaining = Math.min(dtMs, 120)
      let guard = 0
      while (remaining > 0 && running && guard++ < 12) {
        const need = dur - elapsed
        if (remaining >= need) {
          elapsed = dur
          currentFrame?.(1)
          remaining -= need
          index++
          if (index >= steps.length) { complete(); return }
          beginStep()
        } else {
          elapsed += remaining
          currentFrame?.(clamp(elapsed / dur, 0, 1))
          remaining = 0
        }
      }
    },
    manual() {
      if (!deps.canManual()) return false
      if (running) { running = false; currentFrame = undefined; deps.stopMotion() }
      start(true)
      return true
    },
    stretch() {
      if (!deps.canManual()) return false
      if (running) { running = false; currentFrame = undefined; deps.stopMotion() }
      startStretch()
      return true
    },
    stroll() {
      if (!deps.canManual()) return false
      if (running) { running = false; currentFrame = undefined; deps.stopMotion() }
      return startStroll(true)
    },
    interrupt,
    checkOwnership(ownsReaction: boolean) {
      if (running && !ownsReaction) interrupt('lost')
    },
    dispose() { running = false; currentFrame = undefined; steps = [] },
  }
}
