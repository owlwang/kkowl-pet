// Real pet.html regressions for choreography ownership and scaled drag physics.
import assert from 'node:assert/strict'
import { lab } from './cat3dLab.mjs'

const point = (catSize = '100') => ({ fur: '#f1dfc2', eyes: '#5d88b5', pattern: 'point', collar: 'none', catSize })
const reaction = (l, i) => l.inside(i, () => document.querySelector('.winter-mascot').dataset.reaction ?? null)

// A face stroke queues native lean → peek timers. An explicit hunt must own the whole
// sequence instead of being cleared by those stale callbacks or replaced by peek later.
{
  const l = await lab([{ profile: point() }], { columns: 1, live: true })
  try {
    await l.inside(0, () => {
      const body = document.querySelector('.winter-mascot')
      window.motionReactionLog = []
      new MutationObserver(() => window.motionReactionLog.push(body.dataset.reaction ?? null))
        .observe(body, { attributes: true, attributeFilter: ['data-reaction'] })
    })
    const p = await l.inside(0, () => { const b = document.querySelector('.winter-mascot'); return { left: b.offsetLeft, top: b.offsetTop } })
    await l.send(0, { kind: 'pointer', x: p.left + 10, y: p.top + 12, left: 100 })
    await l.page.waitForTimeout(75)
    await l.send(0, { kind: 'pointer', x: p.left + 15, y: p.top + 12, left: 100 })
    await l.page.evaluate(() => { window.posts[0].length = 0 })
    await l.send(0, { kind: 'menu', id: 'hunt-now' })
    await l.page.waitForTimeout(1200)
    assert.equal(await reaction(l, 0), 'custom', 'stale lean must not interrupt the hunt after 195 ms')
    await l.page.waitForTimeout(6800)
    const log = await l.inside(0, () => window.motionReactionLog)
    assert(!log.includes('lean') && !log.includes('peek'), 'stale native gestures must stay cancelled: ' + log.join(','))
    assert.equal(await l.page.evaluate(() => window.posts[0].length), 0, 'choreography must never move the surface')
    console.log('PASS stale lean/peek timers cannot interrupt or follow a manual hunt')
  } finally { await l.browser.close() }
}

// Changing species disposes the stage. The old cat hunt must stop at the same time,
// not resume its next clip on the new dog or fish after the next profile poll.
{
  const l = await lab([{ profile: point('150') }, { profile: point('150') }], { columns: 2, live: true })
  try {
    for (let i = 0; i < 2; i++) {
      await l.send(i, { kind: 'pointer', x: 200, y: 24, left: 100 })
      await l.page.evaluate(i => { window.posts[i].length = 0 }, i)
      await l.send(i, { kind: 'menu', id: 'hunt-now' })
    }
    await l.page.waitForTimeout(1100)
    await l.page.evaluate(() => {
      window.cells_[0].profile = { pet: 'dog', catSize: '150', dogName: '狗' }
      window.cells_[1].profile = { pet: 'fish', catSize: '150', fishName: '鱼' }
    })
    for (let i = 0; i < 2; i++) {
      await l.send(i, { kind: 'enter', x: 200, y: 24, left: 100 })
      // Profile changes arrive through the normal snapshot/poll path. Start the
      // assertion only once the new unscaled species is actually mounted.
      await l.page.waitForFunction(i => window.frames_[i].contentDocument.querySelector('.winter-mascot')?.offsetWidth === 38, i)
      await l.inside(i, () => {
        const body = document.querySelector('.winter-mascot')
        window.speciesReactionLog = []
        new MutationObserver(() => window.speciesReactionLog.push(body.dataset.reaction ?? null))
          .observe(body, { attributes: true, attributeFilter: ['data-reaction'] })
      })
    }
    await l.page.waitForTimeout(2600)
    for (let i = 0; i < 2; i++) {
      assert.equal(await l.inside(i, () => document.querySelector('.winter-mascot').offsetWidth), 38, 'new species must use unscaled body')
      const log = await l.inside(i, () => window.speciesReactionLog)
      for (const name of ['custom', 'caught', 'miss']) assert(!log.includes(name), `old cat hunt leaked into species ${i}: ${log.join(',')}`)
      assert.equal(await l.page.evaluate(i => window.posts[i].length, i), 0, 'species switch must not move the surface')
    }
    console.log('PASS changing to dog/fish stops the old cat hunt immediately')
  } finally { await l.browser.close() }
}

// Carry uses CSS host coordinates but body-local pivots. Both scruff and rotation
// pivots must scale with catSize, otherwise a stationary hold drifts sideways.
{
  const l = await lab([{ profile: point('80') }, { profile: point('100') }, { profile: point('150') }], { columns: 3, live: true })
  try {
    for (let i = 0; i < 3; i++) {
      const p = await l.inside(i, () => { const b = document.querySelector('.winter-mascot'); return { left: b.offsetLeft, top: b.offsetTop, k: b.getBoundingClientRect().width / 38 } })
      const x = p.left + 19 * p.k, y = p.top + 17 * p.k
      await l.send(i, { kind: 'dragstart', x, y, left: 100, lift: 0 })
      await l.send(i, { kind: 'drag', x, y, left: 180, lift: 60 })
    }
    await l.page.waitForTimeout(950)
    for (let i = 0; i < 3; i++) {
      const held = await l.inside(i, () => {
        const b = document.querySelector('.winter-mascot')
        const [x = 0, y = 0] = (b.style.translate || '0 0').split(' ').map(parseFloat)
        const [ox = 0, oy = 0] = b.style.transformOrigin.split(' ').map(parseFloat)
        return { x, y, ox, oy, held: b.hasAttribute('data-held') }
      })
      assert(held.held, 'cat must still be held')
      assert(Math.abs(held.x) < .2 && Math.abs(held.y) < .2, `stationary hold drifted at cell ${i}: ${JSON.stringify(held)}`)
      assert(Math.abs(held.ox - 50) < .2 && Math.abs(held.oy - 20) < .2, `scruff pivot must scale with body: ${JSON.stringify(held)}`)
    }
    for (let i = 0; i < 3; i++) {
      const p = await l.inside(i, () => { const b = document.querySelector('.winter-mascot'); return { left: b.offsetLeft, top: b.offsetTop, k: b.getBoundingClientRect().width / 38 } })
      await l.send(i, { kind: 'drag', x: p.left + 19 * p.k, y: p.top + 17 * p.k, left: 180, lift: 60 })
      await l.send(i, { kind: 'drop', left: 180, lift: 60 })
    }
    await l.page.waitForTimeout(2400)
    assert.deepEqual(await l.page.evaluate(() => window.state.map(s => s.left)), [180, 180, 180])
    const settled = await l.page.evaluate(() => window.posts.map(ps => ps.filter(p => p.settled).map(p => p.left)))
    assert.deepEqual(settled, [[180], [180], [180]], 'every size must save exactly one settled landing')
    console.log('PASS 80/100/150 stationary hold has zero drift and drops at the chosen perch')
  } finally { await l.browser.close() }
}
