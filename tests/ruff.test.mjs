import test from 'node:test'
import assert from 'node:assert/strict'
import { cat, createRig, poses } from '../cat3d/rig.ts'
import { MAX_VERTS } from '../cat3d/gl.ts'

function buildRig(ruff, poseName = 'sit', ruffSize = 1, ruffThick = 1, bodyLength) {
  const rig = createRig(cat)
  const root = { chest: 0, hip: 0, feet: new Float64Array(4), x: 0, y: 0, roll: 0, px: 0, py: 0, sway: 0, shake: 0, tail: 0, curl: 0, raise: 0, drift: { x: 0, y: 0 } }
  const head = { yaw: 0, pitch: 0, roll: 0, ears: [0, 0, 0, 0] }
  const extra = { collar: 0, bell: 0, bow: 0, scarf: 0, pads: [0, 0, 0, 0], ruff, ruffSize, ruffThick, bodyLength }
  return rig.build(poses[poseName], root, head, extra, 0, 0)
}

test('colorpoint ruff builds a full 360 Eevee-scale cloud collar wider than cheeks only when ruff flag is set', () => {
  const base = buildRig(false), withRuff = buildRig(true)
  assert(base.verts > 0 && withRuff.verts > base.verts)
  assert(withRuff.verts < MAX_VERTS, `vertex count ${withRuff.verts} must stay below MAX_VERTS ${MAX_VERTS}`)
  assert.equal(withRuff.verts - base.verts, 25 * 109, 'ruff adds one fixed closed 24x108 torus grid')

  const stride = 11
  let ruffVerts = 0, nonRuffBodyVerts = 0, maxAbsX = 0, minY = Infinity, maxY = -Infinity
  let frontVerts = 0, napeVerts = 0
  for (let i = 0; i < withRuff.verts; i++) {
    const o = i * stride, d = withRuff.mesh[o + 10], m = withRuff.mesh[o + 9]
    assert(Number.isFinite(withRuff.mesh[o]) && Number.isFinite(withRuff.mesh[o + 4]), 'finite position and normal')
    if (d === 5) {
      ruffVerts++
      assert.equal(m, 0, 'ruff uses fur material m=0')
      const x = withRuff.mesh[o], y = withRuff.mesh[o + 1], z = withRuff.mesh[o + 2]
      const nx = withRuff.mesh[o + 3], ny = withRuff.mesh[o + 4], nz = withRuff.mesh[o + 5]
      const len = Math.hypot(nx, ny, nz)
      assert(Math.abs(len - 1) < 1e-3, `ruff normal must be unit length (got ${len})`)
      maxAbsX = Math.max(maxAbsX, Math.abs(x))
      minY = Math.min(minY, y); maxY = Math.max(maxY, y)
      if (z > 18 && Math.abs(x) < 5) frontVerts++
      if (z < -6 && Math.abs(x) < 6) napeVerts++
    } else if (m === 0) nonRuffBodyVerts++
  }
  assert.equal(ruffVerts, 25 * 109)
  assert(nonRuffBodyVerts > 0, 'body tube remains present alongside ruff')
  assert(maxAbsX > 32, `Eevee-scale collar puffs well past cheek half-width 26 (got max |x| ${maxAbsX.toFixed(1)})`)
  assert(frontVerts > 0 && napeVerts > 0, 'collar wraps all 360 degrees including front chest and nape')
  assert(minY > 4 && minY < 19, `bottom rests on upper chest above leg floor (got minY ${minY.toFixed(1)})`)
  assert(maxY > 32, `top tucks under chin/cheeks (got maxY ${maxY.toFixed(1)})`)

  for (const poseName of ['stand', 'walk', 'leap', 'crouch', 'belly']) {
    assert(buildRig(true, poseName).verts < MAX_VERTS, `${poseName} vertex budget stays below MAX_VERTS`)
  }
})

test('non-ruff cat build produces no ruff vertices and keeps stable body detail tags', () => {
  const a = buildRig(false), b = buildRig(false)
  assert.equal(a.verts, b.verts)
  for (let i = 0; i < a.verts; i++) {
    assert.notEqual(a.mesh[i * 11 + 10], 5, 'no vertex uses ruff marker without ruff flag')
    if (a.mesh[i * 11 + 9] === 0) assert.equal(a.mesh[i * 11 + 10], 0, 'non-ruff body keeps detail 0')
  }
})

test('ruffSize and ruffThick independently scale collar spread and fur plumpness within safe bounds', () => {
  const stats = (sk, tk) => {
    const r = buildRig(true, 'sit', sk, tk)
    let maxAbsX = 0, minY = Infinity, minFrontOuter = Infinity, ruffCount = 0
    for (let i = 0; i < r.verts; i++) {
      const o = i * 11
      if (r.mesh[o + 10] !== 5) continue
      ruffCount++
      const x = r.mesh[o], y = r.mesh[o + 1], z = r.mesh[o + 2]
      maxAbsX = Math.max(maxAbsX, Math.abs(x))
      minY = Math.min(minY, y)
      // Front-most lobe silhouette (near forward direction) tells how far fur billows forward.
      if (Math.abs(x) < 8 && z > 0) minFrontOuter = Math.max(minFrontOuter, z)
    }
    return { maxAbsX, minY, frontZ: minFrontOuter, verts: r.verts, ruffCount }
  }
  const s50 = stats(.5, 1), s100 = stats(1, 1), s150 = stats(1.5, 1)
  assert(s50.maxAbsX < s100.maxAbsX - 4, `size 50% narrower than 100% (${s50.maxAbsX.toFixed(1)} vs ${s100.maxAbsX.toFixed(1)})`)
  assert(s150.maxAbsX > s100.maxAbsX + 4, `size 150% wider than 100% (${s150.maxAbsX.toFixed(1)} vs ${s100.maxAbsX.toFixed(1)})`)
  assert(s50.maxAbsX > 19, 'even 50% size ruff stays a real collar outside neck fur')
  assert(s150.minY > 3, `size 150% bottom stays above paw floor (minY ${s150.minY.toFixed(1)})`)

  const t50 = stats(1, .5), t150 = stats(1, 1.5)
  assert(t150.maxAbsX > t50.maxAbsX + 2, `thick 150% puffs wider than thick 50% (${t150.maxAbsX.toFixed(1)} vs ${t50.maxAbsX.toFixed(1)})`)
  assert(t150.minY < t50.minY - 1, `thick 150% lobes fuller/longer than thick 50% (minY ${t150.minY.toFixed(1)} vs ${t50.minY.toFixed(1)})`)
  assert(t150.minY > 2, `thickest collar still clears the floor (${t150.minY.toFixed(1)})`)

  for (const sk of [.5, 1, 1.5]) for (const tk of [.5, 1, 1.5]) {
    for (const pose of ['sit', 'walk', 'crouch', 'leap']) {
      const r = buildRig(true, pose, sk, tk)
      assert(r.verts < MAX_VERTS, `verts under budget for ${sk}/${tk} ${pose}`)
      for (let i = 0; i < r.verts; i++) {
        const o = i * 11
        if (r.mesh[o + 10] !== 5) continue
        assert(Math.abs(Math.hypot(r.mesh[o + 3], r.mesh[o + 4], r.mesh[o + 5]) - 1) < 1e-3, 'unit normal')
      }
    }
  }
})

test('bodyLength elongates torso about hip anchor without stretching head size or shifting hind feet', () => {
  const stance = (k) => {
    const r = buildRig(true, 'stand', 1, 1, k)
    const blocks = []
    let st = -1, n = 0
    for (let i = 0; i <= r.verts; i++) {
      const o = i * 11, isPaw = i < r.verts && r.mesh[o + 9] === 3 && r.mesh[o + 10] === 1
      if (isPaw) { if (st < 0) { st = o; n = 0 } n++ }
      else if (st >= 0) { if (n > 100) blocks.push([st, n]); st = -1; n = 0 }
    }
    // Block order per rig build: [side0 front, side0 hind, side1 front, side1 hind].
    const mean = ([st, cnt]) => {
      let z = 0
      for (let j = 0; j < cnt; j++) z += r.mesh[st + j * 11 + 2]
      return z / cnt
    }
    const fz = (mean(blocks[0]) + mean(blocks[2])) / 2, hz = (mean(blocks[1]) + mean(blocks[3])) / 2
    let hxMin = 1e9, hxMax = -1e9
    for (let i = 0; i < r.verts; i++) {
      const o = i * 11
      if (r.mesh[o + 9] === 1) { hxMin = Math.min(hxMin, r.mesh[o]); hxMax = Math.max(hxMax, r.mesh[o]) }
    }
    return { span: fz - hz, fz, hz, headW: hxMax - hxMin, verts: r.verts }
  }
  const base = stance(1), long = stance(1.5), short = stance(.7)
  assert(long.span > base.span * 1.25, `bodyLength 150% visibly lengthens fore-hind span (${base.span.toFixed(1)} -> ${long.span.toFixed(1)})`)
  assert(short.span < base.span * .8, `bodyLength 70% shortens span (${short.span.toFixed(1)})`)
  assert(Math.abs(long.hz - base.hz) < .2, 'hind paw z stays anchored near hips')
  assert(Math.abs(long.headW - base.headW) < 1e-6, 'skull width is not stretched with torso')
  assert.equal(long.verts, base.verts, 'vertex count unchanged')
})
