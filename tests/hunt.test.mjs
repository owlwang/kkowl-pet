import test from 'node:test'
import assert from 'node:assert/strict'
import { createHunt } from '../hunt.ts'

function bench(opts = {}) {
  let idle = true, canManualFlag = true, mouseOffset = 150, fresh = true, strollPx = 140
  let curLeft = 200, minB = 0, maxB = 600
  const moves = []
  const reactions = [], clips = [], sides = []
  let randomValue = 0.8, randomSeq = null
  const h = createHunt({
    random: () => {
      if (randomSeq && randomSeq.length) return randomSeq.length > 1 ? randomSeq.shift() : randomSeq[0]
      return randomValue
    },
    isIdle: () => idle,
    canManual: () => canManualFlag,
    pointerOffsetX: () => fresh ? mouseOffset : null,
    lastOffsetX: () => mouseOffset,
    aimAtPointer() {},
    surface: () => ({ left: curLeft, minLeft: minB, maxLeft: maxB }),
    strollDist: () => strollPx,
    moveTo(x) { curLeft = x; moves.push(x) },
    playClip(clip, side) { clips.push({ dur: clip.ms, hasHop: !!clip.hop?.length, side }); sides.push(side) },
    playReaction(name, side) { reactions.push(name); sides.push(side) },
    stopMotion() { reactions.push('<stop>') },
  }, { firstWaitMs: 1000, minWaitMs: 30_000, maxWaitMs: 30_000, ...opts.huntOpts })
  return {
    h, reactions, clips, sides, moves,
    setBounds(a, b) { minB = a; maxB = b },
    setStrollDist(v) { strollPx = v },
    advance(ms) { h.advance(ms) },
    runFor(ms, step = 16.7) { for (let t = 0; t < ms && h.running; t += step) h.advance(Math.min(step, ms - t)) },
    runUntilDone(maxMs = 30_000) {
      for (let t = 0; h.running && t < maxMs; t += 16.7) h.advance(16.7)
      assert(!h.running, 'sequence must finish before timeout')
    },
    setIdle(v) { idle = v },
    setCanManual(v) { canManualFlag = v },
    setMouse(offset, isFresh = true) { mouseOffset = offset; fresh = isFresh },
    setRandom(v) { randomValue = v; randomSeq = null },
    setRandomSeq(arr) { randomSeq = [...arr] },
  }
}

test('never auto-starts while busy', () => {
  const b = bench()
  b.setIdle(false)
  for (let t = 0; t < 90_000; t += 250) b.advance(250)
  assert.equal(b.h.running, false)
})

test('pounce stays in place during wind-up then flies to right-side mouse position', () => {
  const b = bench()
  b.setMouse(60)
  assert.equal(b.h.manual(), true)
  b.runFor(1600) // stalk 900 + wiggle 960 wind-up -> still in place
  assert.equal(b.moves.length, 0, 'wind-up must never move canvas position')
  b.runUntilDone()
  assert(b.clips.some(c => c.hasHop), 'plays pounceFly with hop')
  assert(b.sides.every(s => s === 1), 'faces and acts toward right-side mouse')
  assert(Math.abs(b.moves.at(-1) - 260) < 1, `lands at mouse position (origin 200 + offset 60 -> ~260, got ${b.moves.at(-1)?.toFixed(1)})`)
  assert(b.reactions.includes('caught'))
})

test('pounce ballistic lunge is smooth and non-teleporting on both left and right, caps at max bound range', () => {
  for (const [off, expected] of [[150, 350], [-150, 50], [400, 200 + 260]]) {
    const b = bench()
    b.setMouse(off)
    assert.equal(b.h.manual(), true)
    b.runUntilDone()
    assert(Math.abs(b.moves.at(-1) - expected) < 1, `offset ${off} lands at ${expected} (got ${b.moves.at(-1)?.toFixed(1)})`)
    let maxStep = 0
    for (let i = 1; i < b.moves.length; i++) maxStep = Math.max(maxStep, Math.abs(b.moves[i] - b.moves[i - 1]))
    assert(maxStep < 11, `lunge per-16.7ms step smooth (<11px), got ${maxStep.toFixed(2)}`)
    // Monotonic during lunge (no back-and-forth snap during flight).
    const startL = b.moves[0]
    for (let i = 1; i < b.moves.length; i++) {
      const dir = expected >= startL ? 1 : -1
      assert((b.moves[i] - b.moves[i - 1]) * dir >= -1e-9, 'lunge never jumps backward mid-flight')
    }
  }
})

test('mouse on left side faces and acts toward left (side -1)', () => {
  const b = bench()
  b.setMouse(-180)
  assert.equal(b.h.manual(), true)
  b.runUntilDone()
  assert(b.sides.every(s => s === -1), 'all hunt actions face left toward left-side mouse')
})

test('mouse escaping during wind-up lands on miss then lick', () => {
  const b = bench()
  b.setMouse(220)
  assert.equal(b.h.manual(), true)
  b.runFor(1200) // during wind-up
  b.setMouse(420) // mouse escapes far to the right (offset > 82)
  b.runUntilDone()
  assert(b.reactions.includes('miss'))
  assert(b.reactions.includes('lick'))
})

test('manual pounce and stretch work even while task is running / not auto-idle', () => {
  const b = bench()
  b.setIdle(false)
  assert.equal(b.h.manual(), true)
  b.runUntilDone()
  assert.equal(b.h.stretch(), true)
  b.runUntilDone()
})

test('canManual=false (carried / inactive view) blocks manual commands', () => {
  const b = bench()
  b.setCanManual(false)
  assert.equal(b.h.manual(), false)
  assert.equal(b.h.stretch(), false)
})

test('typing interrupt stops in place without position operations', () => {
  const b = bench()
  assert.equal(b.h.manual(), true)
  b.runFor(800)
  assert.equal(b.moves.length, 0, 'no position change before interrupt during wind-up')
  b.h.interrupt('typing')
  assert.equal(b.h.running, false)
  assert(b.reactions.at(-1) === '<stop>')
})

test('explicit menu commands can interrupt and replace an ongoing manual stretch/pounce', () => {
  const b = bench()
  assert.equal(b.h.stretch(), true)
  b.runFor(1000)
  assert(b.h.running)
  assert.equal(b.h.manual(), true, 'manual pounce interrupts in-progress stretch immediately')
  assert(b.clips.at(-1).hasHop || b.clips.some(c => c.dur === 900))
  b.runUntilDone()
  assert.equal(b.h.stretch(), true)
  b.runFor(500)
  assert.equal(b.h.stretch(), true, 'repeating stretch restarts immediately')
  b.runUntilDone()
})

test('auto idle trigger chooses stretch when probability prefers stretch', () => {
  const b = bench({ huntOpts: { firstWaitMs: 1000, autoStretchChance: 1 } })
  b.advance(1000)
  assert.equal(b.h.running, true)
  assert.equal(b.h.sequence, 'stretch')
  assert(b.clips.some(c => c.dur === 3000))
  b.runUntilDone()
})

test('stroll toward right-side mouse moves right smoothly and returns to exact origin', () => {
  const b = bench()
  b.setMouse(200)
  assert.equal(b.h.stroll(), true)
  assert.equal(b.h.sequence, 'stroll')
  b.runUntilDone(30_000)
  assert(b.moves.length > 50, 'stroll posted multiple position steps')
  assert(Math.max(...b.moves) > 295, 'strolled rightward toward mouse by ~105px before returning')
  assert.equal(b.moves.at(-1), 200, 'ends at exact originLeft')
  // Smoothness: no jumps between consecutive steps (quintic ease at 34px/s avg -> tiny deltas)
  let maxDelta = 0
  for (let i = 1; i < b.moves.length; i++) maxDelta = Math.max(maxDelta, Math.abs(b.moves[i] - b.moves[i - 1]))
  assert(maxDelta < 3, `no position jump during stroll (max step ${maxDelta.toFixed(2)}px)`)
})

test('stroll toward left-side mouse moves left and returns to exact origin', () => {
  const b = bench()
  b.setMouse(-160)
  assert.equal(b.h.stroll(), true)
  b.runUntilDone(30_000)
  assert(Math.min(...b.moves) < 140, 'strolled leftward toward left mouse')
  assert.equal(b.moves.at(-1), 200, 'ends at exact originLeft')
})

test('stroll interrupted stops all further position posts immediately', () => {
  const b = bench()
  b.setMouse(160)
  assert.equal(b.h.stroll(), true)
  b.runFor(1400)
  assert(b.moves.length > 5)
  const countAtStop = b.moves.length
  b.h.interrupt('touch')
  b.advance(3000)
  assert.equal(b.h.running, false)
  assert.equal(b.moves.length, countAtStop, 'no position posts after interruption')
})

test('auto idle stroll triggers when mouse in stroll range and skipped when out of range or narrow bounds', () => {
  const a = bench({ huntOpts: { firstWaitMs: 1000, autoStrollChance: 1 } })
  a.setMouse(220)
  a.advance(1000)
  assert.equal(a.h.sequence, 'stroll')
  a.runUntilDone(30_000)

  const far = bench({ huntOpts: { firstWaitMs: 1000, autoStrollChance: 1 } })
  far.setMouse(520) // beyond stroll range
  far.advance(1000)
  assert.notEqual(far.h.sequence, 'stroll')
  far.h.interrupt('hidden')

  const narrow = bench({ huntOpts: { firstWaitMs: 1000, autoStrollChance: 1 } })
  narrow.setBounds(198, 202)
  narrow.setMouse(200)
  narrow.advance(1000)
  assert.notEqual(narrow.h.sequence, 'stroll', 'too little ledge room falls back to stretch/pounce')
  narrow.h.interrupt('hidden')
  assert.equal(narrow.h.stroll(), false, 'manual stroll also refuses when no walkable room')
})

test('stroll distance honors configurable strollDist px and ledge bounds', () => {
  const b = bench()
  b.setStrollDist(300)
  b.setBounds(-200, 600)
  b.setMouse(-50) // mouse only slightly left: configured distance still drives how far it walks
  assert.equal(b.h.stroll(), true)
  b.runUntilDone(60_000)
  assert(Math.abs(Math.min(...b.moves) - (-100)) < 1, `walks configured ~300px left from origin 200 (min ${Math.min(...b.moves).toFixed(1)})`)
  assert.equal(b.moves.at(-1), 200, 'returns to exact origin after 300px stroll')

  b.setStrollDist(50)
  b.setMouse(50)
  b.moves.length = 0
  assert.equal(b.h.stroll(), true)
  b.runUntilDone(60_000)
  assert(Math.max(...b.moves) > 245 && Math.max(...b.moves) < 256, `short 50px stroll reaches ~250px (max ${Math.max(...b.moves).toFixed(1)})`)
  assert.equal(b.moves.at(-1), 200)

  b.setStrollDist(400)
  b.setBounds(150, 230) // narrow ledge: 400px request clamps to left bound 150 -> 50px walk inside bounds
  b.moves.length = 0
  assert.equal(b.h.stroll(), true)
  b.runUntilDone(60_000)
  assert(Math.max(...b.moves) <= 230 && Math.min(...b.moves) >= 150, 'never walks past ledge bounds')
  assert.equal(b.moves.at(-1), 200)
})

test('touch interrupt during airborne lunge stops all further position posts', () => {
  const b = bench()
  b.setMouse(140)
  b.h.manual()
  b.runFor(2100) // inside pounceFly flight (wind-up 1860 + 240ms)
  assert(b.moves.length > 3, 'lunge already moving position')
  const count = b.moves.length
  b.h.interrupt('touch')
  b.advance(1000)
  assert.equal(b.moves.length, count, 'zero position posts after touch interrupt')
})
