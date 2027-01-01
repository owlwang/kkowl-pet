// Choreography for the cat's own hunts: stalking a mouse pointer, wiggling its rump,
// bursting into a pounce, batting at what it caught and strolling back. Custom clips
// are played on the stage's reaction slot and end naturally on their springs.
import type { Clip } from './clips.ts'
import { OFF, legSample, strollPhase, strollTurnMid, type StrollPlan } from './walkGait.ts'

/** Lock eyes on the prey, drop low and hold still. `side` is mirrored by the stage. */
export function stalkLock(): Clip {
  return {
    ms: 900,
    pose: [[0, 'crouch'], [900, 'crouch']],
    face: [[0, 'alert'], [160, 'focus'], [900, 'focus']],
    head: [[0, 2, 1], [220, 5, 2, 3], [560, 4, 1, 2], [900, 4, 2, 2]],
    ear: [[80, 18, .3], [260, 28, .4], [700, 24], [900, 26]],
    otherEar: [[60, 10, .2], [220, 22, .3], [680, 18], [900, 22]],
    tail: [[0, -12], [260, -18], [600, -10], [900, -14]],
  }
}

/** A quiet step closer: one forepaw reaches ahead, the head peers after it. */
export function stalkStep(step: number): Clip {
  const leadPaw = step % 2 === 0
  return {
    ms: 520,
    pose: [[0, 'crouch'], [520, 'crouch']],
    face: [[0, 'focus'], [520, 'focus']],
    head: [[0, 4, 2], [180, 6, 3, 4], [340, 5, 2, 3], [520, 5, 2, 3]],
    ...(leadPaw
      ? { paw: [[40, 4, -4], [220, 9, -9], [360, 7, -1], [500, 4, 0]], ear: [[60, 22], [300, 30], [520, 26]] }
      : { otherPaw: [[40, 4, -4], [220, 9, -9], [360, 7, -1], [500, 4, 0]], otherEar: [[60, 20], [300, 28], [520, 24]] }),
    tail: [[0, -14], [250, -6], [520, -12]],
    swish: { at: 80, ms: 420, power: 5, hz: 9 },
  }
}

/** Slow, deliberate pre-pounce weight shift (a few lazy hip sways, never a fast rump buzz). */
export function wiggleReady(): Clip {
  return {
    ms: 960,
    pose: [[0, 'crouch'], [960, 'crouch']],
    face: [[0, 'focus'], [560, 'wide'], [960, 'wide']],
    back: [[0, 0, 0, 0, 1, 1], [280, 0, 0, 0, 1.02, 1.0], [620, 0, 0, 0, 1.04, .96], [960, 0, 0, 0, 1.06, .94]],
    wag: { at: 50, ms: 860, power: 5.0, hz: 2.1 },
    paw: [[100, 3, 0], [420, 4.5, -1], [820, 5, 0], [960, 5, 0]],
    otherPaw: [[120, 3, 0], [440, 4.5, -1], [840, 5, 0], [960, 5, 0]],
    pads: [[0, .3], [260, .65], [900, .8], [960, .8]],
    ear: [[80, 26], [480, 31], [960, 33]],
    otherEar: [[80, 24], [480, 29], [960, 31]],
    tail: [[0, 8], [280, -8], [560, 7], [820, -6], [960, -3]],
  }
}

/** Explosive take-off: gather and leap high with hind legs tucked, forepaws striking up and ahead. */
export function pounceFly(hopScale = 1, compact = 1): Clip {
  const c = Math.max(.4, Math.min(1, compact)), tScale = c
  return {
    ms: 560,
    own: [0, 560],
    lead: [[0, 0]],
    turn: [[0, 44 * tScale], [230, 52 * tScale], [560, 38 * tScale]],
    pose: [[0, 'crouch'], [50, 'stand'], [110, 'leap'], [380, 'leap'], [450, 'crouch'], [560, 'crouch']],
    hop: [[30, 420, +(32 * hopScale).toFixed(2)]],
    face: [[0, 'wide'], [420, 'wide'], [560, 'alert']],
    head: [[0, 4, 2], [130, 5, 0, -2], [235, 5, 1, 0], [480, 4, 2, 0], [560, 4, 2, 0]],
    paw: [[30, 6, -10], [150, 13, -16, 0, 0, 3], [240, 15, -18, 0, 0, 4], [360, 13, -15, 0, 0, 3], [470, 6, -6], [560, 3, -3]],
    otherPaw: [[40, 5, -9], [160, 12, -15, 0, 0, 3], [250, 14, -17, 0, 0, 4], [370, 12, -14, 0, 0, 3], [480, 5, -5], [560, 2, -2]],
    pads: [[0, .2], [80, .9], [370, .8], [510, .3], [560, .2]],
    otherPads: [[0, .2], [80, .9], [370, .8], [510, .3], [560, .2]],
    ear: [[40, 8], [120, -28, .4], [340, -24], [560, -10]],
    otherEar: [[40, 8], [120, -26, .4], [340, -22], [560, -10]],
    tail: [[0, -10 * c], [110, 24 * c], [240, 22 * c], [420, 10 * c], [560, 4 * c]],
  }
}

/** Touchdown: body sinks over the caught spot, rump settles, paws pin down. */
export function landHold(): Clip {
  return {
    ms: 520,
    pose: [[0, 'catch'], [380, 'crouch'], [520, 'crouch']],
    back: [[0, 0, 0, 0, 1.1, .86], [170, 0, 0, 0, .97, 1.04], [340, 0, 0, 0, 1.02, .98], [520, 0, 0, 0, 1, 1]],
    face: [[0, 'wide'], [200, 'focus'], [520, 'focus']],
    paw: [[0, 5, -8], [120, 2, 0], [320, 3, -2], [520, 2, 0]],
    otherPaw: [[0, 4, -8], [120, 2, 0], [320, 3, -2], [520, 2, 0]],
    pads: [[0, .9], [300, .7], [520, .5]],
    tail: [[0, 18], [220, 4], [520, -6]],
  }
}

/** Batting at the pinned prey: alternating soft pats. */
export function batPrey(round: number): Clip {
  const first = round % 2 === 0
  return {
    ms: 780,
    pose: [[0, 'crouch'], [780, 'crouch']],
    face: [[0, 'focus'], [600, 'smile'], [780, 'soft']],
    ...(first
      ? { paw: [[40, 5, -6], [200, 13, -18, 0, 0, 4], [340, 12, -2], [480, 12, -15, 0, 0, 4], [620, 6, -2], [780, 3, 0]] }
      : { otherPaw: [[40, 5, -6], [200, 13, -18, 0, 0, 4], [340, 12, -2], [480, 12, -15, 0, 0, 4], [620, 6, -2], [780, 3, 0]] }),
    head: [[0, 3, 5], [240, 4, 7, 2], [480, 3, 5], [780, 3, 4]],
    tail: [[0, -8], [260, 8], [520, -10], [780, 0]],
    charm: [200, .6],
  }
}

/**
 * Deep front-down cat stretch: sink the chest into bow, reach both forepaws well ahead,
 * close eyes in bliss with a tiny tongue peek and high tail, hold, then rise and sit back.
 */
export function deepStretch(compact = 1): Clip {
  const c = Math.max(.35, Math.min(1, compact)), droop = 0
  return {
    ms: 3000,
    own: [0, 2800],
    turn: [[0, -28], [460, -40], [2040, -40], [2760, 0]],
    pose: [[0, 'sit'], [220, 'crouch'], [480, 'bow'], [2040, 'bow'], [2360, 'stand'], [2720, 'sit']],
    face: [[0, 'soft'], [380, 'squint'], [620, 'rest'], [1950, 'rest'], [2180, 'squint'], [2520, 'soft']],
    tongue: [[760, -1], [1240, 0]],
    paw: [[0, 0, 0], [360, 2, 0, 0, 0, 4], [540, 3, 0, 0, 0, 13], [2040, 3, 0, 0, 0, 14], [2280, 1, 0, 0, 0, 3], [2680, 0, 0, 0, 0, 0]],
    otherPaw: [[30, 0, 0], [390, 2, 0, 0, 0, 4], [570, 3, 0, 0, 0, 13], [2060, 3, 0, 0, 0, 14], [2300, 1, 0, 0, 0, 3], [2700, 0, 0, 0, 0, 0]],
    pads: [[0, .2], [560, .6], [1960, .5], [2500, 0]],
    head: [[0, 0, 1], [480, 1, -2, 2, 0, 10], [900, 1, -4, 0, 0, 15], [1800, 1, -4, 0, 0, 15], [2160, 0, -2, 2, 0, 4], [2720, 0, 0]],
    back: [[350, 0, 0], [560, 0, 0, 0, .97, 1.06], [1500, 0, 0, 0, .96, 1.05], [2040, 0, 0, 0, 1, 1], [2380, 0, 0, 0, 1.03, .97], [2820, 0, 0]],
    raise: c === 1 ? [[100, 0], [450, 1], [2100, 1], [2560, 0]] : [[100, 0], [450, c * c], [1960, c * c], [2320, 0]],
    tail: [[0, droop], [600, droop - 8 * c], [1150, droop + 8 * c], [1700, droop - 6 * c], [2260, droop]],
    ...(c < 1 ? { curl: [[0, 0], [460, -(1 - c) * 38], [1960, -(1 - c) * 38], [2320, 0]] } : {}),
    charm: [540, .8],
  }
}

/** Stand up and turn gently toward the direction of an upcoming stroll. */
export function strollLook(ms = 460): Clip {
  const dur = Math.max(200, Math.round(ms)), mid = Math.round(dur * .48)
  return {
    ms: dur,
    pose: [[0, 'sit'], [mid, 'walk'], [dur, 'walk']],
    turn: [[0, 8], [dur, 34]],
    lead: [[0, 0], [dur, -4]],
    face: [[0, 'alert'], [dur, 'open']],
    ear: [[0, 12], [dur, 18]],
    head: [[0, 0, 0], [dur, 0, .6, .8]],
    tail: [[0, 2], [dur, 6]],
  }
}

/**
 * Unhurried, elegant four-beat lateral walk in true cat sequence: right hind → right fore → left hind → left fore.
 * Each paw spends ~64% of the cycle on the ground and 36% in a smooth forward arc, so it walks rather than trots.
 * `startTurn` / `endTurn` are signed relative to `side` so successive steps chain without yaw jumps.
 */
export function strollWalk(plan: StrollPlan, startTurn = 32, endTurn = 44, compact = 1): Clip {
  const dur = Math.max(400, Math.round(plan.dur)), n = Math.max(40, Math.ceil(dur / 24))
  const c = Math.max(.45, Math.min(1, compact)), tMid = strollTurnMid(c), tailAmp = 3.2 * c
  const sampleLeg = (key: 'LF' | 'RF' | 'LH' | 'RH') => {
    const out: NonNullable<Clip['paw']> = [], k = plan.reach
    for (let i = 0; i <= n; i++) {
      const t = Math.round(dur * i / n), ph = strollPhase(t / dur, plan), { fwd, lift } = legSample(ph, OFF[key], k, plan.lift * c)
      // Channel layout [ms, lateralX, -liftY, _, _, fwdZ]; pure function of gait phase so stance slope cancels ledge motion.
      out.push([t, 0, -lift, 0, 0, fwd])
    }
    return out
  }
  const back: NonNullable<Clip['back']> = [], head: NonNullable<Clip['head']> = [], tail: NonNullable<Clip['tail']> = []
  for (let i = 0; i <= n; i++) {
    const t = Math.round(dur * i / n), ph = strollPhase(t / dur, plan) * Math.PI * 2
    back.push([t, 0, 0, 0, 1 + .004 * Math.sin(ph * 2), 1 + .004 * Math.cos(ph * 2)])
    head.push([t, 0, .35 * Math.sin(ph * 2), .3 * Math.sin(ph), 0])
    tail.push([t, (1 - c) * -18 + tailAmp * Math.sin(ph + .6)])
  }
  const t1 = Math.min(360, Math.round(dur * .16)), t2 = Math.max(t1 + 1, dur - Math.min(320, Math.round(dur * .15)))
  return {
    ms: dur,
    pose: [[0, 'walk'], [dur, 'walk']],
    turn: [[0, startTurn * (.7 + .3 * c)], [t1, tMid], [t2, tMid], [dur, endTurn * (.7 + .3 * c)]],
    lead: [[0, -4], [t1, -10 * c], [t2, -10 * c], [dur, -4]],
    face: [[0, 'open'], [dur, 'open']],
    paw: sampleLeg('LF'), otherPaw: sampleLeg('RF'), foot: sampleLeg('LH'), otherFoot: sampleLeg('RH'),
    back, head, tail,
    ear: [[0, 12], [t1, 15], [t2, 15], [dur, 12]],
  }
}


/** Standing calmly on four legs, turning a little toward the mouse to sniff and look curiously. */
export function strollPause(ms = 1600): Clip {
  const dur = Math.max(300, Math.round(ms)), a = Math.round(dur * .28), b = Math.round(dur * .6), c1 = Math.round(dur * .5), f1 = Math.round(dur * .35)
  return {
    ms: dur,
    pose: [[0, 'walk'], [dur, 'walk']],
    turn: [[0, 46], [dur, 34]],
    lead: [[0, -4], [dur, 0]],
    face: [[0, 'open'], [f1, 'alert'], [dur, 'soft']],
    head: [[0, 0, 1], [a, .8, 2.4, 1.5, 2], [b, -.4, 1.4, -1.2, -1.5], [dur, 0, .8]],
    ear: [[0, 14], [c1, 22], [dur, 16]],
    tail: [[0, 5], [c1, 9], [dur, 5]],
  }
}

/** Soft final settle from four-legged stand back onto haunches facing forward at home. */
export function strollSettle(ms = 560, fromTurn = 20): Clip {
  const dur = Math.max(200, Math.round(ms))
  return {
    ms: dur,
    pose: [[0, 'walk'], [Math.round(dur * .62), 'sit'], [dur, 'sit']],
    turn: [[0, fromTurn], [dur, 4]],
    lead: [[0, -4], [dur, 0]],
    face: [[0, 'soft'], [dur, 'open']],
    tail: [[0, 6], [dur, 0]],
  }
}

/** Relaxed walk back to its own perch. */
export function walkHome(): Clip {
  return {
    ms: 1100,
    own: [0, 950],
    pose: [[0, 'stand'], [780, 'stand'], [1100, 'sit']],
    face: [[0, 'alert'], [700, 'open'], [1100, 'soft']],
    head: [[0, 2, 1], [250, 3, 2], [500, 2, 0], [780, 3, 1], [1100, 0, 0]],
    tail: [[0, 6], [260, 16], [520, 8], [780, 14], [1100, 4]],
    raise: [[0, .3], [700, .5], [1100, 0]],
    ear: [[0, 8], [400, 4], [1100, 0]],
    otherEar: [[0, 8], [400, 4], [1100, 0]],
  }
}
