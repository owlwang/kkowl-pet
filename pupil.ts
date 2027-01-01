// Ambient-light pupil response for the round-eyed colorpoint cat. Pure and deterministic by hour.
// Local wall-clock hour drives ambient daylight: bright day -> small pupil with lots of blue iris;
// dark night -> large round pupil that nearly fills the eye, leaving a small blue ring.

const smooth = (a: number, b: number, x: number) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

/** 0 = dark night (dilated pupil), 1 = bright daytime light (small pupil). Smooth dawn/dusk transitions. */
export function daylightFactor(hour: number): number {
  if (!Number.isFinite(hour)) return .75
  const h = ((hour % 24) + 24) % 24
  return smooth(6.0, 8.5, h) * (1 - smooth(17.5, 20.0, h))
}

/**
 * Black pupil half-width and half-height in shader/model units for a daylight factor 0..1.
 * Daylight: small round dot (~2.0 × 2.35) inside a wide blue iris. Night: dilated (~5.2 × 5.6),
 * which fills most of an ~8.2 half-width round eye while keeping a soft blue ring and double catchlights.
 * A tiny mood nod keeps focus/alert expressions alive without overriding light.
 */
/** Safety ceiling on pupil half-radii so even 200% user scale keeps a soft blue iris ring (aperture ~8.2). */
export const PUPIL_MAX_X = 6.2, PUPIL_MAX_Y = 6.5

export function colorpointPupil(daylight: number, moodWide = 2.02, moodHigh = 3.22, scale = 1): [number, number] {
  const l = Math.max(0, Math.min(1, daylight))
  const dayX = 2.0, dayY = 2.35, nightX = 5.2, nightY = 5.6
  const moodRatio = Math.max(.85, Math.min(1.12, moodHigh / 3.22)) - 1
  const k = Math.max(.4, Math.min(2.2, Number.isFinite(scale) ? scale : 1))
  const px = (nightX + (dayX - nightX) * l) * k * (1 + moodRatio * .45)
  const py = (nightY + (dayY - nightY) * l) * k * (1 + moodRatio * .35)
  return [Math.min(PUPIL_MAX_X, px), Math.min(PUPIL_MAX_Y, py)]
}
