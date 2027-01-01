import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import test from 'node:test'
import { collars, initial, pointCoat, profile } from '../profile.ts'
import { canReload, createProfileReader, sameAppearance, sameProfile } from '../profileSync.ts'

test('appearance comparison covers colorpoint coat fields only', () => {
  assert(sameAppearance(pointCoat, { ...pointCoat }))
  assert(sameAppearance(pointCoat, { ...pointCoat }))
  for (const patch of [{ fur: '#1c1b21' }, { eyes: '#77c6ff' }, { collar: 'bell' }]) {
    assert(!sameAppearance(pointCoat, { ...pointCoat, ...patch }), JSON.stringify(patch))
  }
})

test('a late read cannot block, overwrite or unlock a newer read', async () => {
  for (const oldFirst of [true, false]) {
    const reader = createProfileReader()
    const old = Promise.withResolvers(), fresh = Promise.withResolvers()
    const applied = []
    const apply = value => applied.push(value.nickname)
    const first = reader.refresh(() => old.promise, apply)
    reader.invalidate()
    const second = reader.refresh(() => fresh.promise, apply)
    const finishOld = async () => { old.resolve(initial); await first }
    if (oldFirst) {
      await finishOld()
      let extraReads = 0
      await reader.refresh(async () => { extraReads++; return initial }, apply)
      assert.equal(extraReads, 0)
    }
    fresh.resolve({ ...initial, nickname: 'Cookie' })
    await second
    if (!oldFirst) await finishOld()
    assert.deepEqual(applied, ['Cookie'])
  }
})

test('editing, hiding or disposing invalidates pending success and failure callbacks', async () => {
  const reader = createProfileReader()
  for (const outcome of ['resolve', 'reject']) {
    const request = Promise.withResolvers()
    const pending = reader.refresh(() => request.promise, assert.fail, assert.fail)
    reader.invalidate()
    request[outcome](initial)
    await pending
  }
})

test('a failed read leaves the next attempt available', async () => {
  const reader = createProfileReader()
  const events = []
  await reader.refresh(async () => { throw Error() }, assert.fail, () => events.push('retry'))
  await reader.refresh(async () => initial, result => events.push(result))
  assert.deepEqual(events, ['retry', initial])
})

test('background sync only runs for clean drafts, preserving pending saves and retries', () => {
  for (const status of ['ready', 'saved']) {
    assert(canReload(status, false))
    assert(!canReload(status, true))
  }
  for (const status of ['saving', 'writeError', 'readError', 'loading']) {
    assert(!canReload(status, false))
    assert(!canReload(status, true))
  }
})

test('profile is colorpoint-only and migrates legacy dog, fish and non-point configs to Cookie', () => {
  assert.deepEqual(profile({}), initial)
  const legacyDog = profile({ pet: 'dog', pattern: 'tabby', dogName: '豆豆', dogEars: 'long', fishName: '大蓝', nickname: ' Cookie\n ' })
  assert.equal(legacyDog.pet, 'cat')
  assert.equal(legacyDog.pattern, 'point')
  assert.equal(legacyDog.nickname, 'Cookie')
  for (const gone of ['dogName', 'dogEars', 'fishName']) assert(!(gone in legacyDog), gone + ' removed')
  const legacyCat = profile({ pet: 'cat', pattern: 'calico', fur: '#E69A50', eyes: '#77C6FF' })
  assert.equal(legacyCat.pattern, 'point')
  assert.equal(legacyCat.fur, '#e69a50')
  assert.equal(legacyCat.eyes, '#77c6ff')

  assert(sameProfile(initial, { ...initial }))
  for (const [key, value] of [['nickname', 'x'], ['catSize', '120'], ['ruffSize', '120'], ['ruffThick', '80'], ['fur', '#000000'], ['eyes', '#000000'], ['collar', 'bow']]) {
    assert(!sameProfile(initial, { ...initial, [key]: value }), key)
  }
})

test('ruffSize and ruffThick validate percentage strings in 50–150% with step 5 and clamp safely', () => {
  for (const key of ['ruffSize', 'ruffThick']) {
    assert.equal(profile({ [key]: '50' })[key], '50')
    assert.equal(profile({ [key]: '100' })[key], '100')
    assert.equal(profile({ [key]: '150' })[key], '150')
    assert.equal(profile({ [key]: '10' })[key], '50')
    assert.equal(profile({ [key]: '999' })[key], '150')
    assert.equal(profile({ [key]: '123' })[key], '125')
    assert.equal(profile({ [key]: '100' })[key], '100')
    for (const bad of ['abc', '', 120, null, undefined, {}]) assert.equal(profile({ [key]: bad })[key], '100', `${key} bad ${String(bad)}`)
  }
  assert.equal(profile({ catSize: '40' }).catSize, '80')
  assert.equal(profile({ catSize: '180' }).catSize, '180')
  assert.equal(profile({ catSize: '200' }).catSize, '180')
})

test('ghost.json patch schema matches colorpoint-only Profile keys and enums', () => {
  const patch = JSON.parse(readFileSync(new URL('../ghost.json', import.meta.url), 'utf8')).tools.find(t => t.name === 'pet_profile').parameters.properties.patch
  assert.equal(patch.additionalProperties, false)
  assert.deepEqual(Object.keys(patch.properties).sort(), Object.keys(initial).sort())
  assert.deepEqual(patch.properties.pet.enum, ['cat'])
  assert.deepEqual(patch.properties.pattern.enum, ['point'])
  assert.deepEqual(patch.properties.collar.enum, collars)
})
