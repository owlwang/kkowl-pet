import test from 'node:test'
import assert from 'node:assert/strict'
import { daylightFactor, colorpointPupil, PUPIL_MAX_X, PUPIL_MAX_Y } from '../pupil.ts'

test('daylightFactor is 1 in bright day and 0 at night with smooth transitions', () => {
  assert.equal(daylightFactor(12), 1)
  assert.equal(daylightFactor(15), 1)
  assert.equal(daylightFactor(22), 0)
  assert.equal(daylightFactor(2), 0)
  assert.equal(daylightFactor(23), 0)
  assert.equal(daylightFactor(21), 0)
  assert.equal(daylightFactor(8), daylightFactor(8)) // deterministic
  const morning = daylightFactor(7.2), evening = daylightFactor(18.8)
  assert(morning > 0 && morning < 1, 'dawn transition is fractional')
  assert(evening > 0 && evening < 1, 'dusk transition is fractional')
  assert(daylightFactor(7) < daylightFactor(8), 'dawn monotonically brightens')
  assert(daylightFactor(18) > daylightFactor(19.5), 'dusk monotonically darkens')
  assert(Number.isFinite(daylightFactor(NaN)))
})

test('colorpoint pupil is small and round by day, dilates expressively at night without dark-void horror', () => {
  const [dayX, dayY] = colorpointPupil(1)
  const [nightX, nightY] = colorpointPupil(0)
  const eyeR = 8.23
  assert(dayX < 2.6 && dayY < 3, `day pupil should be small, got ${dayX}×${dayY}`)
  assert(Math.abs(dayX - dayY) < .5, 'day pupil is round-ish, not a narrow slit')
  assert(nightX > 4.8 && nightY > 5.2, `night pupil should dilate clearly vs day, got ${nightX}×${nightY}`)
  assert(nightX / dayX > 2.4, 'night pupil is over 2.4x wider than day pupil')
  assert(nightX < eyeR - 1.8 && nightY < eyeR - 1.8, 'night pupil leaves a generous soft blue ring rather than filling like a void')
  const ringMin = Math.min(eyeR - nightX, eyeR - nightY), ringMax = Math.max(eyeR - nightX, eyeR - nightY)
  assert(ringMin > 2 && ringMax < 3.4, `blue ring should be soft and even (${ringMin.toFixed(2)}..${ringMax.toFixed(2)})`)
  assert(Math.abs(nightX - nightY) < .5, 'night pupil is round-ish')
  const [midX] = colorpointPupil(.5)
  assert(midX > dayX && midX < nightX, 'midday/dusk interpolation sits between day and night')
})

test('pupilSize scale scales black pupil with default unchanged and night blue-ring safety cap', () => {
  assert.deepEqual(colorpointPupil(.7, 2.02, 3.22, 1), colorpointPupil(.7, 2.02, 3.22), 'scale 1 identical to default')
  const [d1x] = colorpointPupil(1, 2.02, 3.22, 1), [d2x] = colorpointPupil(1, 2.02, 3.22, 1.5)
  assert(d2x > d1x * 1.4, 'day pupil scales up with pupilSize')
  const [dSmallX] = colorpointPupil(1, 2.02, 3.22, .5)
  assert(dSmallX < d1x * .6, 'day pupil scales down with pupilSize')
  const [nx, ny] = colorpointPupil(0, 2.02, 3.22, 2)
  assert.equal(nx, PUPIL_MAX_X); assert.equal(ny, PUPIL_MAX_Y)
  const aperture = 8.23
  assert(aperture - nx > 1.4 && aperture - ny > 1.2, 'even 200% pupil size keeps a visible blue ring around black pupil')
})
