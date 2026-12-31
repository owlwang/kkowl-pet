import test from 'node:test'
import assert from 'node:assert/strict'
import { cat, createRig, poses } from '../cat3d/rig.ts'
import { MAX_VERTS } from '../cat3d/gl.ts'

function buildRig(ruff) {
  const rig = createRig(cat)
  const root = { chest: 0, hip: 0, feet: new Float64Array(4), x: 0, y: 0, roll: 0, px: 0, py: 0, sway: 0, shake: 0, tail: 0, curl: 0, raise: 0, drift: { x: 0, y: 0 } }
  const head = { yaw: 0, pitch: 0, roll: 0, ears: [0, 0, 0, 0] }
  const extra = { collar: 0, bell: 0, bow: 0, scarf: 0, pads: [0, 0, 0, 0], ruff }
  return rig.build(poses.sit, root, head, extra, 0, 0)
}

test('colorpoint neck ruff builds a bandana bib mesh (lower in front than nape) only when ruff flag is set', () => {
  const base = buildRig(false), withRuff = buildRig(true)
  assert(base.verts > 0 && withRuff.verts > base.verts)
  assert(withRuff.verts < MAX_VERTS, `vertex count ${withRuff.verts} must stay below MAX_VERTS ${MAX_VERTS}`)
  assert.equal(withRuff.verts - base.verts, 25 * 65, 'ruff adds one fixed closed bandana grid')

  const stride = 11
  let ruffVerts = 0, nonRuffBodyVerts = 0, frontMinY = Infinity, napeVerts = 0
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
      // Chest bib hangs in front (positive z near neck heading) and tucks up at the back of the neck.
      if (z > 12 && Math.abs(x) < 5) frontMinY = Math.min(frontMinY, y)
      if (z < 1.5 && Math.abs(x) < 6) napeVerts++
    } else if (m === 0) nonRuffBodyVerts++
  }
  assert.equal(ruffVerts, 25 * 65)
  assert(nonRuffBodyVerts > 0, 'body tube remains present alongside ruff')
  assert(Number.isFinite(frontMinY), 'front bib present')
  assert.equal(napeVerts, 0, 'bandana has NO vertices at the back of the neck (never a full collar ring)')
})

test('non-ruff cat build produces no ruff vertices and keeps stable body detail tags', () => {
  const a = buildRig(false), b = buildRig(false)
  assert.equal(a.verts, b.verts)
  for (let i = 0; i < a.verts; i++) {
    assert.notEqual(a.mesh[i * 11 + 10], 5, 'no vertex uses ruff marker without ruff flag')
    if (a.mesh[i * 11 + 9] === 0) assert.equal(a.mesh[i * 11 + 10], 0, 'non-ruff body keeps detail 0')
  }
})
