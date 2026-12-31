// The cat's own hunting and stretching choreography — in place, never touching perch or position.
// Pure timeline driven by advance(dtMs) so behaviour is deterministic and testable.
import type { Clip } from './cat3d/clips.ts'
import type { Reaction } from './cat3d/reactions.ts'
import { batPrey, deepStretch, landHold, pounceFly, stalkLock, wiggleReady } from './cat3d/huntClips.ts'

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
  playClip(clip: Clip, side: number): void
  playReaction(name: Reaction, side: number): void
  stopMotion(): void
}

type Step = { dur: number }
type StageFactory = () => Step

export function createHunt(deps: HuntDeps, options: {
  firstWaitMs?: number
  minWaitMs?: number
  maxWaitMs?: number
  minAutoDist?: number
  maxAutoDist?: number
  autoStretchChance?: number
} = {}) {
  const minWait = options.minWaitMs ?? 26_000, maxWait = options.maxWaitMs ?? 48_000
  const minAutoDist = options.minAutoDist ?? 42, maxAutoDist = options.maxAutoDist ?? 380
  const stretchChance = options.autoStretchChance ?? 0.6
  let running = false, manualMode = false
  let waitMs = options.firstWaitMs ?? (16_000 + deps.random() * 12_000)
  let steps: StageFactory[] = [], index = 0, dur = 1, elapsed = 0
  let playSequence: string | null = null, dir = 1, lastOffset = 0

  function rand(a: number, b: number) { return a + (b - a) * deps.random() }
  function scheduleNext(ms?: number) { waitMs = ms ?? rand(minWait, maxWait) }

  function beginStep() {
    if (index >= steps.length) { complete(); return }
    elapsed = 0
    dur = Math.max(1, steps[index]!().dur)
  }

  function complete() {
    running = false
    playSequence = null
    deps.stopMotion()
    scheduleNext()
  }

  function interrupt(kind: 'typing' | 'touch' | 'task' | 'hidden' | 'lost') {
    if (!running) return
    running = false
    playSequence = null
    deps.stopMotion()
    scheduleNext(kind === 'touch' ? 18_000 + rand(0, 10_000) : 22_000 + rand(0, 14_000))
  }

  function startStretch() {
    running = true
    manualMode = true
    playSequence = 'stretch'
    const side = deps.random() < .5 ? 1 : -1
    steps = [() => {
      deps.playClip(deepStretch(), side)
      return { dur: 3000 }
    }]
    index = 0
    beginStep()
  }

  function start(manual: boolean) {
    running = true
    manualMode = manual
    playSequence = null
    const known = deps.pointerOffsetX() ?? deps.lastOffsetX()
    let targetOffset = known ?? (deps.random() < .5 ? -1 : 1) * 110
    if (manual && Math.abs(targetOffset) < 24) targetOffset = targetOffset >= 0 ? 48 : -48
    dir = targetOffset >= 0 ? 1 : -1
    lastOffset = targetOffset
    const offsetNow = () => deps.pointerOffsetX() ?? lastOffset

    steps = [
      // 1. Stare and crouch in place.
      () => { deps.playClip(stalkLock(), dir); return { dur: 900 } },
      // 2. Rump wiggle in place.
      () => { deps.playClip(wiggleReady(), dir); return { dur: 760 } },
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
        deps.playClip(pounceFly(deps.hopScale?.() ?? 1), dir)
        return { dur: 560 }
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
        if (canPounce && deps.random() >= stretchChance) { start(false); return }
        startStretch()
        return
      }
      deps.aimAtPointer()
      let remaining = Math.min(dtMs, 120)
      let guard = 0
      while (remaining > 0 && running && guard++ < 12) {
        const need = dur - elapsed
        if (remaining >= need) {
          elapsed = dur
          remaining -= need
          index++
          if (index >= steps.length) { complete(); return }
          beginStep()
        } else {
          elapsed += remaining
          remaining = 0
        }
      }
    },
    manual() {
      if (!deps.canManual()) return false
      if (running) { running = false; deps.stopMotion() }
      start(true)
      return true
    },
    stretch() {
      if (!deps.canManual()) return false
      if (running) { running = false; deps.stopMotion() }
      startStretch()
      return true
    },
    interrupt,
    checkOwnership(ownsReaction: boolean) {
      if (running && !ownsReaction) interrupt('lost')
    },
    dispose() { running = false; steps = [] },
  }
}
