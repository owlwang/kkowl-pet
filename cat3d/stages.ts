// Cat-only stage registry: one feline stage per mascot element, shared by the chat page and the wardrobe preview.
import { type Profile } from '../profile.ts'
import { createStage, type Stage } from './stage.ts'
import { cat } from './rig.ts'

const calls = ['front', 'turn', 'visible', 'motion', 'react', 'stopReaction', 'act', 'greet', 'stopGreeting', 'touched', 'earAt', 'hangs', 'climbs', 'swims', 'tailAt',
  'point', 'leave', 'typed', 'carryLook', 'carry', 'drop', 'dispose'] as const
type Shared = Pick<Stage, typeof calls[number]>

function createPlace(el: HTMLElement) {
  const stage = createStage(el, cat)
  const shared = Object.fromEntries(calls.map(name => [name, (...args: unknown[]) => (stage[name] as (...args: unknown[]) => unknown)(...args)])) as Shared
  return {
    ...shared,
    dress(profile: Profile, dark: boolean) { stage.wear(cat, profile, dark) },
  }
}
type Place = ReturnType<typeof createPlace>

const places = new Map<HTMLElement, Place>()
let worn: [Profile, boolean] | null = null

export function open(el: HTMLElement) {
  const place = createPlace(el)
  places.set(el, place)
  if (worn) place.dress(...worn)
  return place
}
/** The place of a mascot. mascot.ts opens it before anything else asks. */
export const stageOf = (el: HTMLElement) => places.get(el)!
export function dress(profile: Profile, dark: boolean) {
  worn = [profile, dark]
  for (const place of places.values()) place.dress(...worn)
}
export function closeAll() {
  for (const place of places.values()) place.dispose()
  places.clear()
}
