// Shared stride-phase clock for Cookie's four-beat walk. Ledge position and leg motion
// are driven by the SAME cumulative gait phase: while a paw is planted, its linear
// backward slide relative to the body cancels the body's forward ledge motion, so the
// paw's world position stays put instead of skating.

export const SWING_FRAC = .38
export const DUTY_FRAC = 1 - SWING_FRAC // .62 planted, .38 swinging -> always 2-3 paws on the ground
export const STRIDE_PERIOD_MS = 1120    // one full four-leg cycle at steady pace

// Leg-local phase u = frac(phase - offset); swing occupies u in [0, SWING_FRAC), stance u in [SWING_FRAC, 1).
// Swing starts at global phase == offset: offsets 0, .25, .5, .75 give lateral footfalls LH -> LF -> RH -> RF.
export const OFF = { LH: 0, LF: .25, RH: .5, RF: .75 } as const



export type StrollPlan = {
  dur: number          // walk duration in ms
  cycles: number       // total stride cycles across dur (drives phase)
  reach: number        // base fore/aft paw excursion in model units (half-amplitude)
  lift: number         // peak swing paw lift in model units
}

const clamp01 = (v: number) => Math.max(0, Math.min(1, v))
const frac = (x: number) => ((x % 1) + 1) % 1

/** Smooth rate ramp envelope: 0 -> 1 over rIn, 1, then 1 -> 0 over rOut. */
const R_IN = .16, R_OUT = .2
// Antiderivative of smoothstep 3v^2-2v^3 is v^3 - .5v^4.
const antiS = (v: number) => v * v * v - .5 * v * v * v * v
function integral(x: number) {
  const u = clamp01(x)
  if (u <= R_IN) return R_IN * antiS(u / R_IN)
  if (u < 1 - R_OUT) return .5 * R_IN + (u - R_IN)
  return .5 * R_IN + (1 - R_OUT - R_IN) + (R_OUT * (antiS(1) - antiS((1 - u) / R_OUT)))
}
const I_TOTAL = integral(1)

/** Normalized integrated stride phase fraction in [0, 1] at normalized walk time u = t/dur. */
export function strollProgress(u: number): number { return integral(u) / I_TOTAL }
/** Cumulative stride phase (in cycles) at normalized walk time u. */
export function strollPhase(u: number, plan: StrollPlan): number { return plan.cycles * strollProgress(u) }

/**
 * Position along one paw's cycle in model Z relative to body (positive forward toward the mouse):
 * swing lifts & moves forward -reach -> +reach; stance slides back linearly +reach -> -reach.
 * During stance d(fwd)/d(phase) = -2*reach/DUTY_FRAC exactly, matching ledge advance per cycle.
 */
export function legSample(phase: number, offset: number, reach: number, liftH: number): { fwd: number, lift: number } {
  const u = frac(phase - offset)
  if (u < SWING_FRAC) {
    const v = u / SWING_FRAC, s = .5 - .5 * Math.cos(Math.PI * v)
    return { fwd: reach * (2 * s - 1), lift: liftH * Math.pow(Math.sin(Math.PI * v), 1.05) }
  }
  const w = (u - SWING_FRAC) / DUTY_FRAC
  return { fwd: reach * (1 - 2 * w), lift: 0 }
}

/** Calibrated screen px of ledge advance per 1 model unit of paw Z per 1.0 catSize scale (base reference). */
/** Calibrated against live WebGL paw projection: screen px along ledge per model Z unit at catSize 1.0. */
export const DEFAULT_C_PER_MODEL_Z = .3

export const STROLL_BASE_TURN = 46
/** Mid-walk body turn angle for compact factor c (shared by clip turns and position projection). */
export function strollTurnMid(compact: number): number { return STROLL_BASE_TURN * (.40 + .60 * Math.max(.45, Math.min(1, compact))) }

/** Builds a walk plan whose stride geometry and duration advance exactly deltaPx with matched paw motion. */
export function planStroll(deltaPx: number, sizeK = 1, compact = 1, cPerModelZ = DEFAULT_C_PER_MODEL_Z): StrollPlan {
  const absDelta = Math.abs(deltaPx)
  // Natural stride length stays within a comfortable range even on long (300-400px) strolls.
  const reach = Math.max(15, Math.min(23, 16 + absDelta * .014))
  // Effective ledge px per model Z unit follows sin(midTurn) projection and catSize scale.
  const c = cPerModelZ * sizeK * (Math.sin(strollTurnMid(compact) * Math.PI / 180) / Math.sin(STROLL_BASE_TURN * Math.PI / 180))
  // Cycles derive strictly from distance and stride geometry -> exact zero-slip closure for any delta.
  const cycles = Math.abs(deltaPx) / ((2 * reach / DUTY_FRAC) * c)
  // Comfortable cadence: leisurely for short ambles, gently brisker for long walks (still a 4-beat walk).
  const periodMs = Math.max(740, Math.min(960, 920 - absDelta * .4))
  return { dur: Math.max(300, Math.round(cycles * periodMs)), cycles, reach, lift: reach * .7 }
}
