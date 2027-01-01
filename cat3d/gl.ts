// A small WebGL2 renderer for one flat-shaded character. Two passes:
//   1. colour + packed depth into a supersampled target
//   2. resolve, outer rim from dilated coverage, inner contour from depth steps
// Everything is drawn in "cat units": the 86 × 84 space of the SVG cat, y up,
// origin on the ledge. Orthographic, so the head never changes size.
export const STRIDE = 11 // position 3, normal 3, material-space 3, material, detail
export const MAX_VERTS = 10000

type Uniforms = Record<string, number | ArrayLike<number>>
/** Shader inputs by name: the coat changes when the cat is dressed, the face every frame. */
export type Look = { fur: number[], coat: Uniforms, edge: Uniforms }
export type Face = {
  /** half width, upper lid, lower lid, openness — for each eye */
  uLid: Float32Array
  /** x, y, radius x, radius y — for each eye */
  uIris: Float32Array
  /** closed curve: +1 asleep (U), −1 smiling (∩) */
  uArc: Float32Array
  /** 1 shows the tongue, below 0 the mouth opens for a yawn */
  uTongue: number
  /** 1 raises the brows in the middle. Only for an animal that has them. */
}
/** A round-ended stroke next to the cat, a dot when both ends meet. */
export type Fx = { uSeg: number[], uR: number, uSoft: number, uTint: number[] }

const PITCH = 9 * Math.PI / 180
export const TILT_Y = Math.cos(PITCH), TILT_Z = Math.sin(PITCH)
const sceneVs = `#version 300 es
layout(location=0) in vec3 aPos; layout(location=1) in vec3 aNor; layout(location=2) in vec3 aUv; layout(location=3) in vec2 aMat;
uniform vec4 uView;
const vec2 PITCH = vec2(${TILT_Y}, ${TILT_Z});
out vec3 vNor; out vec3 vUv; flat out int vMat; out float vDetail; out float vDepth;
vec3 tilt(vec3 p){ return vec3(p.x, p.y*PITCH.x - p.z*PITCH.y, p.y*PITCH.y + p.z*PITCH.x); }
void main(){
  vec3 p = tilt(aPos);
  vNor = tilt(aNor); vUv = aUv; vMat = int(aMat.x+.5); vDetail = aMat.y; vDepth = p.z;
  gl_Position = vec4(p.xy*uView.xy + uView.zw, -p.z/220., 1.);
}`

const sceneFs = `#version 300 es
precision highp float; precision highp int;
in vec3 vNor; in vec3 vUv; flat in int vMat; in float vDetail; in float vDepth;
layout(location=0) out vec4 oColor; layout(location=1) out vec4 oData;
uniform vec3 uPal[13];
uniform int uPattern;
uniform vec3 uEye, uPupil, uInk, uNose; uniform float uEyeRim, uGloss, uShade, uSheen, uTongue;
uniform vec4 uLid[2]; uniform vec4 uIris[2]; uniform float uArc[2];
float cover(float d){ return clamp(.5 - d/max(fwidth(d),1e-4), 0., 1.); }
const vec2 EYE = vec2(11.6, 3.2); // eyes lean slightly outwards

// A single rounded seal-point mask: dark from the bridge into the muzzle and directly around the eyes,
// fading out to the cream coat (no pale ring between eye and mask).
vec3 faceCoat(vec3 p, vec3 base){
  float front = smoothstep(5., 16., p.z);
  float d = length(vec2(p.x / 21.5, (p.y + 2.0) / 16.0));
  float w = 1. - smoothstep(.80, 1.25, d);
  return mix(base, uPal[3], w * .95 * front);
}
vec3 eyes(vec3 col, vec3 p){
  for(int i=0;i<2;i++){
    float side = i==0?-1.:1.;
    vec2 q = p.xy - vec2(side*EYE.x, EYE.y);
    float c = .9972, s = .075*side; q = vec2(c*q.x + s*q.y, -s*q.x + c*q.y);
    vec4 lid = uLid[i];
    if(lid.w>.24){
      vec2 r = vec2(lid.x, max(.4,(q.y>0.?lid.y:lid.z)*lid.w));
      float k0 = length(q/r), d = k0*(k0-1.)/max(length(q/(r*r)),1e-3);
      if(uEyeRim>.01) col = mix(col, uInk, uEyeRim*cover(d-1.15));
      vec3 eye = mix(uEye, vec3(1.,.97,.91), uGloss*smoothstep(2.,-8.,q.y)*.6);
      vec4 k = uIris[i];
      vec2 pq = (q-k.xy)/k.zw;
      float pr = length(pq);
      // Lively blue iris with depth: brighter inner ring next to pupil, slightly deeper outer limbal ring.
      float dOut = (pr-1.)*min(k.z,k.w), outerD = -d;
      float innerGlow = exp(-pow((dOut-1.5)/2.4, 2.)), outerRing = smoothstep(2.6,.4,outerD);
      eye = mix(uEye, uEye*vec3(.76,.83,.94), outerRing*.75);
      eye = mix(eye, vec3(.63,.85,1.), innerGlow*.42*clamp((8.2-k.x)/3.,.4,1.));
      eye = mix(eye, uPupil, cover((pr-1.)*min(k.z,k.w)));
      // Double corneal catchlights on top of pupil + iris so eyes sparkle instead of reading as dark voids.
      float g1 = cover(length(q-vec2(-2.6,3.3))-1.45);
      float g2 = cover(length(q-vec2(2.8,-2.5))-.78);
      eye = mix(eye, vec3(1.,.985,.95), g1*.96);
      eye = mix(eye, vec3(1.,.985,.95), g2*.78);
      col = mix(col, eye, cover(d));
    } else {
      // Closed: one round-ended stroke. Exact distance to a shallow arc.
      float x = clamp(q.x,-6.4,6.4), u = x/6.4;
      float y = uArc[i]*(2.7*u*u-1.5);
      float slope = uArc[i]*5.4*u/6.4;
      float d = length(vec2(q.x-x, (q.y-y)/sqrt(1.+slope*slope))) - 1.12;
      col = mix(col, uInk, cover(d));
    }
  }
  vec2 n = p.xy - vec2(0.,-5.3);
  float tri = max(abs(n.x)*.80 + (-n.y)*.62 - 1.55, n.y-.95);
  col = mix(col, uNose, cover(tri-.35));
  if(uTongue>.01) col = mix(col, vec3(.91,.51,.55), uTongue*cover(length((n-vec2(0.,-4.6))/vec2(1.,1.35))-1.9));
  if(uTongue<-.02){
    // Yawn: the mouth opens downwards from under the nose, tongue at the bottom.
    float o = -uTongue; vec2 m = n-vec2(0.,-3.6-3.9*o);
    float hole = cover(length(m/vec2(3.3*(.6+.4*o),3.9*o+.2))*3.-3.);
    col = mix(col, mix(vec3(.36,.12,.15), vec3(.91,.51,.55), cover(length((m+vec2(0.,2.7*o))/vec2(1.15,1.))-2.2*o)), hole);
  }
  return col;
}
void main(){
  vec3 n = normalize(vNor), col;
  int m = vMat;
  if(m==0){
    col = uPal[0];
    // Cloud mane on the neck: warm cream with soft lobe valleys, inner wall melting into chest fur.
    if(uPattern==5 && vDetail > 4.5 && vDetail < 5.5) {
      float petal = vUv.z;
      float outer = cos(vUv.y * 6.2831853);
      float rim = smoothstep(-.8, .1, outer);
      float lobeTone = .56 - .2 * (1. - petal) - .08 * (1. - outer);
      vec3 cream = mix(uPal[0], uPal[1], lobeTone);
      col = mix(col, cream, .22 + .78 * rim);
    }
  }
  else if(m==1){ col = faceCoat(vUv, uPal[0]); if(vUv.z>0.) col = eyes(col, vUv); }
  else if(m==2){ // colorpoint dark ears with warmer inner surface
    float in_ = cover(max(abs(vUv.y)-.56*(1.-vUv.z*.9), vUv.z-.76));
    col = mix(uPal[3], mix(uPal[0], uPal[3], .38), in_*step(.0,vDetail)*.85);
  }
  else if(m==3) col = mix(uPal[0], uPal[3], 1.-smoothstep(.18,.44,vUv.x)); // legs & dark point paws
  else if(m==4) col = mix(uPal[0], uPal[3], .9); // dark point tail
  else { col = uPal[m]; if(m==7 && vDetail>.5) col = mix(col, vec3(.737,.894,.831), cover(abs(abs(vUv.x-.76)-.13)-.045)); }

  // Cartoon light: one soft-edged shadow step and a faint top plane.
  float l = dot(n, normalize(vec3(-.42,.78,.52)));
  float lit = smoothstep(-.20,-.08,l);
  bool face = m==1 && vUv.z>4.;
  col *= mix(face ? mix(1.,uShade,.35) : uShade, 1., lit);
  if(m<5 && !face) col += uSheen*smoothstep(.70,.86,l);
  float far = vDepth;
  float d = clamp(far/240.+.5, 0., 1.)*255.;
  oColor = vec4(col, 1.);
  float oTag = m==0 && vDetail > 4.5 ? .5 : (m==1 ? 1. : 0.);
  oData = vec4(floor(d)/255., fract(d), oTag, 1.);
}`

const postVs = `#version 300 es
layout(location=0) in vec2 aPos; out vec2 vUv; void main(){ vUv=aPos*.5+.5; gl_Position=vec4(aPos,0.,1.); }`
const postFs = `#version 300 es
precision highp float;
in vec2 vUv; out vec4 oColor;
uniform sampler2D uColor, uData; uniform vec2 uTexel; uniform float uRim, uLineWidth, uSs;
uniform vec3 uRimA, uRimB, uRimC, uLine; uniform vec2 uRimX;
float depth(vec2 p){ vec4 d = texture(uData,p); return d.a<.5 ? -999. : (d.r*255.+d.g)/255.*240.-120.; }
float stepAt(vec2 p, float here, float hereT){
  vec4 d = texture(uData, p);
  float nb = d.a<.5 ? -999. : (d.r*255.+d.g)/255.*240.-120.;
  float s = nb - here;
  if(hereT > .4 && hereT < .7 && abs(d.b - hereT) < .1) s = 0.;
  return s;
}
void main(){
  vec3 sum = vec3(0.); float a = 0., line = 0.;
  int n = int(uSs);
  for(int j=0;j<n;j++) for(int i=0;i<n;i++){
    vec2 p = vUv + (vec2(i,j) - .5*(uSs-1.))*uTexel;
    vec4 c = texture(uColor,p);
    sum += c.rgb*c.a; a += c.a;
    if(c.a>.5){
      // Draw the contour on the farther surface, next to whatever covers it (skip fluff-group seams).
      float here = depth(p), step_ = 0., hereT = texture(uData, p).b; vec2 w = uTexel*uLineWidth;
      step_ = max(step_, stepAt(p+vec2(w.x,0.), here, hereT)); step_ = max(step_, stepAt(p-vec2(w.x,0.), here, hereT));
      step_ = max(step_, stepAt(p+vec2(0.,w.y), here, hereT)); step_ = max(step_, stepAt(p-vec2(0.,w.y), here, hereT));
      line += smoothstep(5.5,10.5,step_);
    }
  }
  float inv = 1./(uSs*uSs); a *= inv; line *= inv; sum *= inv;
  sum = mix(sum, uLine*a, line*.85);
  // Dilate per subsample, so the outer edge is as smooth as the fur's.
  float grown = a;
  if(a<.999){
    grown = 0.;
    for(int j=0;j<n;j++) for(int i=0;i<n;i++){
      vec2 p = vUv + (vec2(i,j) - .5*(uSs-1.))*uTexel;
      float hit = texture(uColor,p).a; vec2 o = vec2(uRim,0.);
      for(int k=0;k<20 && hit<.99;k++){
        hit = max(hit, max(texture(uColor,p+o*uTexel).a, texture(uColor,p+o*.5*uTexel).a));
        o = mat2(.95105652,.30901699,-.30901699,.95105652)*o; // a twentieth of a turn
      }
      grown += hit;
    }
    grown = max(a, grown*inv);
  }
  float g = clamp((vUv.x-uRimX.x)/(uRimX.y-uRimX.x),0.,1.);
  vec3 rim = g<.46 ? mix(uRimA,uRimB,g/.46) : mix(uRimB,uRimC,(g-.46)/.54);
  float r = grown*(1.-a);
  oColor = vec4(sum + rim*r, a + r);
}`

const fxVs = `#version 300 es
layout(location=0) in vec2 aPos; uniform vec4 uView, uSeg; uniform float uR; out vec2 vP;
void main(){ vec2 lo=min(uSeg.xy,uSeg.zw)-uR-1.5, hi=max(uSeg.xy,uSeg.zw)+uR+1.5; vP=mix(lo,hi,aPos*.5+.5);
  gl_Position=vec4(vP*uView.xy+uView.zw,0.,1.); }`
const fxFs = `#version 300 es
precision highp float; in vec2 vP; out vec4 oColor; uniform vec4 uSeg, uTint; uniform float uR, uSoft;
void main(){ vec2 a=vP-uSeg.xy, b=uSeg.zw-uSeg.xy; if(uSoft>0.) a.y*=uSoft; float h=clamp(dot(a,b)/max(dot(b,b),1e-4),0.,1.);
  float d=length(a-b*h)-uR; float c=uSoft>0.?pow(smoothstep(0.,-uR,d),1.2):clamp(.5-d/max(fwidth(d),1e-4),0.,1.);
  c*=uTint.a; oColor=vec4(uTint.rgb*c,c); }`

/** Creates the WebGL renderer for Cookie's colorpoint shader. */
export function createRenderer(canvas: HTMLCanvasElement) {
  const gl = canvas.getContext('webgl2', { antialias: false, depth: false, powerPreference: 'low-power' })
  if (!gl) return null
  const program = (vs: string, fs: string) => {
    const p = gl.createProgram()
    const shaders = ([[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]] as const).map(([type, source]) => {
      const s = gl.createShader(type)!
      gl.shaderSource(s, source); gl.compileShader(s); gl.attachShader(p, s)
      return s
    })
    gl.linkProgram(p)
    if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost())
      throw new Error('cat3d shader: ' + [gl.getProgramInfoLog(p), ...shaders.map(s => gl.getShaderInfoLog(s))].join('\n'))
    shaders.forEach(s => gl.deleteShader(s))
    // One setter per uniform, chosen by its type in the shader.
    const set: Record<string, (value: Iterable<number>) => void> = {}
    for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) {
      const { name, type } = gl.getActiveUniform(p, i)!, at = gl.getUniformLocation(p, name)
      const kind = ({ [gl.FLOAT]: '1fv', [gl.FLOAT_VEC2]: '2fv', [gl.FLOAT_VEC3]: '3fv', [gl.FLOAT_VEC4]: '4fv' } as const)[type] ?? '1iv'
      set[name.replace('[0]', '')] = value => gl[`uniform${kind}`](at, value as number[])
    }
    return (...groups: Uniforms[]) => {
      gl.useProgram(p)
      for (const group of groups) for (const name in group) { const v = group[name]; set[name](typeof v === 'number' ? [v] : v as number[]) }
    }
  }
  const scene = program(sceneVs, sceneFs), post = program(postVs, postFs), fx = program(fxVs, fxFs)

  const sceneVao = gl.createVertexArray(), vbo = gl.createBuffer()
  gl.bindVertexArray(sceneVao)
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer())
  gl.bindBuffer(gl.ARRAY_BUFFER, vbo)
  gl.bufferData(gl.ARRAY_BUFFER, MAX_VERTS * STRIDE * 4, gl.DYNAMIC_DRAW)
  for (const [at, size, offset] of [[0,3,0], [1,3,3], [2,3,6], [3,2,9]]) {
    gl.enableVertexAttribArray(at); gl.vertexAttribPointer(at, size, gl.FLOAT, false, STRIDE * 4, offset * 4)
  }
  const quadVao = gl.createVertexArray()
  gl.bindVertexArray(quadVao)
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1,-1, 1,-1, -1,1, 1,1]), gl.STATIC_DRAW)
  gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0)

  const fbo = gl.createFramebuffer(), depth = gl.createRenderbuffer()
  // The colour stays on texture unit 0 and the packed depth on unit 1.
  const layers = [gl.LINEAR, gl.NEAREST].map((filter, i) => {
    const texture = gl.createTexture()
    gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, texture)
    for (const [name, value] of [[gl.TEXTURE_MIN_FILTER, filter], [gl.TEXTURE_MAG_FILTER, filter], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]])
      gl.texParameteri(gl.TEXTURE_2D, name, value)
    return texture
  })
  post({ uColor: 0, uData: 1 })
  gl.clearColor(0, 0, 0, 0)
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)

  let width = 0, height = 0, ss = 0, bound: Uint16Array | null = null, worn: Look | null = null
  const resize = (w: number, h: number, samples: number) => {
    if (w === width && h === height && samples === ss) return
    width = canvas.width = w; height = canvas.height = h; ss = samples
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo)
    layers.forEach((texture, i) => {
      gl.activeTexture(gl.TEXTURE0 + i)
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w * ss, h * ss, 0, gl.RGBA, gl.UNSIGNED_BYTE, null)
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, texture, 0)
    })
    gl.bindRenderbuffer(gl.RENDERBUFFER, depth)
    gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, w * ss, h * ss)
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, depth)
    gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1])
  }
  /** The part of the page the mesh covers and `margin` around it, in device pixels from the lower left. */
  const covered = (mesh: Float32Array, end: number, unit: number, ox: number, oy: number, margin: number) => {
    let left = Infinity, right = -Infinity, low = Infinity, high = -Infinity
    for (let i = 0; i < end; i += STRIDE) {
      const x = mesh[i], y = mesh[i + 1] * TILT_Y - mesh[i + 2] * TILT_Z
      if (x < left) left = x
      if (x > right) right = x
      if (y < low) low = y
      if (y > high) high = y
    }
    const x = Math.floor(ox + left * unit - margin), y = Math.floor(oy + low * unit - margin)
    return [x, y, Math.ceil(ox + right * unit + margin) - x, Math.ceil(oy + high * unit + margin) - y] as const
  }
  return {
    /** w, h: page in device pixels. unit: device pixels per cat unit. ox, oy: ledge origin in device pixels from the lower left. */
    draw(mesh: Float32Array, verts: number, indices: Uint16Array, look: Look, face: Face, w: number, h: number, dpr: number, unit: number, ox: number, oy: number, under: Fx[], over: Fx[]) {
      resize(w, h, dpr < 1.5 ? 3 : 2)
      const view = { uView: [2 * unit / w, 2 * unit / h, 2 * ox / w - 1, 2 * oy / h - 1] }
      gl.bindFramebuffer(gl.FRAMEBUFFER, fbo)
      gl.viewport(0, 0, w * ss, h * ss)
      gl.disable(gl.BLEND); gl.enable(gl.DEPTH_TEST)
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)
      gl.bindVertexArray(sceneVao)
      if (indices !== bound) gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, bound = indices, gl.STATIC_DRAW)
      gl.bindBuffer(gl.ARRAY_BUFFER, vbo)
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, mesh, 0, verts * STRIDE)
      if (look !== worn) { worn = look; scene(look.coat); post(look.edge) }
      scene(view, face)
      gl.drawElements(gl.TRIANGLES, indices.length, gl.UNSIGNED_SHORT, 0)

      gl.bindFramebuffer(gl.FRAMEBUFFER, null)
      gl.viewport(0, 0, w, h)
      gl.disable(gl.DEPTH_TEST); gl.enable(gl.BLEND)
      gl.clear(gl.COLOR_BUFFER_BIT)
      gl.bindVertexArray(quadVao)
      const strokes = (list: Fx[]) => { fx(view); for (const stroke of list) { fx(stroke); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4) } }
      strokes(under)
      const rim = Math.max(1.55 * unit, 1.05)
      post({ uTexel: [1 / (w * ss), 1 / (h * ss)], uSs: ss, uRim: rim * ss, uLineWidth: 1.15 * unit * ss, uRimX: [(ox - 29 * unit) / w, (ox + 39 * unit) / w] })
      // The outline costs far more than the pet. Most of the page is empty and needs none.
      gl.enable(gl.SCISSOR_TEST); gl.scissor(...covered(mesh, verts * STRIDE, unit, ox, oy, rim + 2))
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
      gl.disable(gl.SCISSOR_TEST)
      strokes(over)
    },
    dispose() { gl.getExtension('WEBGL_lose_context')?.loseContext() },
  }
}
export type Renderer = NonNullable<ReturnType<typeof createRenderer>>
