export const patterns = ['point'] as const
export const collars = ['none', 'bell', 'bow', 'scarf'] as const
/** Cookie only: the longhair colorpoint cat. */
export type Profile = {
  nickname: string
  catSize: string
  /** Torso length scale: '70'–'160' percent string (step 5, default '100'). */
  bodyLength: string
  /** Outer spread / overall size of the cloud ruff: '50'–'150' percent string (step 5, default '100'). */
  ruffSize: string
  /** Fur fullness / plumpness of the ruff lobes: '50'–'150' percent string (step 5, default '100'). */
  ruffThick: string
  /** Stroll target distance in px: '40'–'400' px string (step 10, default '140'). */
  strollDist: string
  /** Black pupil size scale: '50'–'200' percent string (step 5, default '100'; night keeps blue ring). */
  pupilSize: string
  fur: string
  eyes: string
  pattern: typeof patterns[number]
  collar: typeof collars[number]
  pet: 'cat'
}
/** What a coat of the cat is made of. */
export type CatCoat = Pick<Profile, 'fur' | 'eyes' | 'pattern' | 'collar'>

export const furs = ['#1c1b21', '#858fa4', '#f9eee0', '#e69a50', '#b27655', '#e6c29a', '#f1dfc2']
export const irises = ['#fbf9f4', '#9cdd85', '#64dbc4', '#77c6ff', '#5d88b5', '#ffcf63', '#bc7c50']
export const pointCoat: CatCoat = { fur: '#f1dfc2', eyes: '#5d88b5', pattern: 'point', collar: 'none' }
export const initial: Profile = { ...pointCoat, nickname: '', catSize: '100', bodyLength: '100', ruffSize: '100', ruffThick: '100', strollDist: '140', pupilSize: '100', pet: 'cat' }

const pct = (value: unknown, min: number, max: number) => {
  const n = typeof value === 'string' && /^\d{2,3}$/.test(value.trim()) ? Number(value.trim()) : NaN
  if (!Number.isFinite(n)) return '100'
  return String(Math.min(max, Math.max(min, Math.round(n / 5) * 5)))
}

const pxDist = (value: unknown) => {
  const n = typeof value === 'string' && /^\d{2,3}$/.test(value.trim()) ? Number(value.trim()) : NaN
  if (!Number.isFinite(n)) return '140'
  return String(Math.min(400, Math.max(40, Math.round(n / 10) * 10)))
}

/** 宿主原生设置或旧版本 KV 可以只给部分字段；非重点色猫与小狗/小鱼配置一律归一到 Cookie。 */
export function profile(raw: unknown): Profile {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new Error('Missing pet settings')
  const data = raw as Partial<Record<keyof Profile, unknown>> & Record<string, unknown>
  const color = (value: unknown, fallback: string) =>
    typeof value === 'string' && /^#[a-f0-9]{6}$/i.test(value) ? value.toLowerCase() : fallback
  const name = (value: unknown) => typeof value === 'string' ? value.replace(/[\r\n\t]/g, ' ').trim().slice(0, 24) : ''
  return {
    nickname: name(data.nickname),
    catSize: pct(data.catSize, 80, 180),
    bodyLength: pct(data.bodyLength, 70, 160),
    ruffSize: pct(data.ruffSize, 50, 150),
    ruffThick: pct(data.ruffThick, 50, 150),
    strollDist: pxDist(data.strollDist),
    pupilSize: pct(data.pupilSize, 50, 200),
    fur: color(data.fur, initial.fur),
    eyes: color(data.eyes, initial.eyes),
    pattern: 'point',
    collar: (collars as readonly string[]).includes(data.collar as string) ? data.collar as Profile['collar'] : initial.collar,
    pet: 'cat',
  }
}
/** What Cookie wears around its neck (under the longhair ruff). */
export function collarOf(pet: Profile) { return pet.collar }
