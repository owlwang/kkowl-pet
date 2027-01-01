import { createPerch, type Perch } from './perch.ts'
import { createHunt } from './hunt.ts'
import { bridge } from './cat3d/bridge.ts'
import { initial, type Profile } from './profile.ts'
import { createProfileReader, sameProfile } from './profileSync.ts'
import { outfit } from './cat3d/outfit.tsx'
import { mascot } from './cat3d/mascot.ts'
import { winterCatCarry } from './cat3d/winterCatCarry.ts'
import { copyFor, type LocaleCode } from './locale.ts'
import { early, today } from './day.ts'
import { activityOf } from './task.ts'
import './cat3d/winter.css'
import './pet.css'

const mount = document.getElementById('app')!
// The surface is initially at 28% and has no idle-position acknowledgement.
// Never paint the default cat while a different perch is being read.
mount.style.opacity='0'
let snapshotReady=false, firstPaint=0, movingToPerch=false
function reveal() {
  cancelAnimationFrame(firstPaint)
  firstPaint=0
  movingToPerch=false
  if (reduced || reducedMotion.matches) mount.style.transition='none'
  else mount.style.removeProperty('transition')
  mount.style.removeProperty('opacity')
}
function present() {
  if (!active || !origin || !caughtUp || !snapshotReady || !mount.style.opacity || firstPaint) return
  // Paint the saved coat and perch position for two frames before showing the view.
  firstPaint=requestAnimationFrame(()=>{firstPaint=requestAnimationFrame(reveal)})
}
const body = document.createElement('span')
body.className = 'winter-mascot'
mount.append(body)
const clothes = outfit()
clothes.wear(initial)
const label = document.createElement('span')
label.id = 'pet-status'
document.body.append(label)
const player = mascot(body)
player.visible(false)
const reader = createProfileReader<{value:Profile,perch:Perch|null,morning:string|null,leased:boolean}>()
let cat = initial, locale: LocaleCode = 'en'
// `open`: the page is on screen. `active`: it also holds the lease, so this is where the pet is.
let open = false, focused = false, leased = false, active = false
let reading = false, again = false, claim: number | undefined, fastTimer: number | undefined
let fastClaims = 0
let stretched: string | null | undefined // the last day it did, once that has been read
let lastRead = -Infinity, poll: number | undefined
let origin: string | undefined
let left = 0, lift = 0, maxLeft = 0, composerHeight = 0, reduced = false
let target: number | null = null
let lastDrag: {left:number,lift:number} | null = null
let anchored=false
let down: {x:number,y:number} | null = null
let dx=0, dy=0, releaseAt=0, offsetX=0, offsetY=0
let airborne=false
// #19766 forces land after 1800 ms even if the iframe missed its last RAF.
const HOST_LAND_MS=1800
const reducedMotion=matchMedia('(prefers-reduced-motion: reduce)')
let minX=0, maxX=0, minY=0, maxY=0
// The host reports a stop by hand just like a finished task. What gives it away
// is a pointer that has only now come to the corner with the stop button.
const STOP_WIDTH=120, STOP_MS=3000
let nearStop=-Infinity, floor=60, wide=88
// The first layout after the page came into view tells how things stand, not what just happened.
let caughtUp=false
let taskState: 'idle'|'running'|'waiting'|'failed' = 'idle'
function activity(state: unknown, quiet = false) {
  taskState = activityOf(state)
  player.activity(taskState, !quiet && caughtUp, performance.now()-nearStop<STOP_MS)
}
const clamp=(n:number,min:number,max:number)=>Math.max(min,Math.min(max,n))
// Foot anchor of the unscaled 38×37 box inside the canvas (25 + 41*38/86), so size changes
// grow around the paws instead of shifting the saved perch.
const ORIGIN_X_CSS = 41 * 38 / 86, FOOT_ANCHOR_X = 25 + ORIGIN_X_CSS
let appliedSize = ''
const sizeScale = () => cat.pet === 'cat' ? clamp(Number(cat.catSize) / 100 || 1, .8, 1.8) : 1
function applySize(force = false) {
  const k = cat.pet === 'cat' ? sizeScale() : 1, key = `${cat.pet}:${k}`
  if (!force && appliedSize === key) return
  appliedSize = key
  body.style.width = `${38*k}px`
  body.style.height = `${37*k}px`
  body.style.left = `${FOOT_ANCHOR_X - ORIGIN_X_CSS*k}px`
  window.dispatchEvent(new Event('resize'))
}
applySize(true)
// Idle position messages move both the iframe and the host-owned hit polygon.
// Unlike animated drops this one-shot restoration is valid in reduced motion too.
const perch=createPerch(x=>{
  if(!active || !origin)return
  left=x
  movingToPerch=!!mount.style.opacity
  window.parent.postMessage({type:'cindy:pet-position',left:x,lift:0},origin)
},value=>host.land(value))

// Autonomous in-place choreography (hunt and stretch). Never modifies surface position or perch state.
const HUNT_OWNED_REACTIONS = new Set(['custom', 'caught', 'miss', 'curious', 'lick'])
let pointerFresh = false, lastPointerCompX: number | null = null, lastPointerCanvasY = 24, lastTypingAt = -Infinity
const hunt = createHunt({
  random: () => Math.random(),
  canManual: () => cat.pet === 'cat' && active && !reduced && !reducedMotion.matches && !carry.busy() && !body.hasAttribute('data-carry'),
  isIdle: () => cat.pet === 'cat' && active && !reduced && !reducedMotion.matches && taskState === 'idle' && performance.now() - lastTypingAt > 5000
    && !carry.busy() && !body.dataset.reaction && !body.hasAttribute('data-carry') && !body.hasAttribute('data-napping')
    && !body.hasAttribute('data-greeting') && !body.hasAttribute('data-play') && !body.hasAttribute('data-affection'),
  pointerOffsetX: () => pointerFresh && lastPointerCompX !== null ? lastPointerCompX - (left + FOOT_ANCHOR_X) : null,
  lastOffsetX: () => lastPointerCompX === null ? null : lastPointerCompX - (left + FOOT_ANCHOR_X),
  aimAtPointer() {
    if (!pointerFresh || lastPointerCompX === null) return
    const k = sizeScale()
    const canvasX = lastPointerCompX - left
    player.aimPointer((canvasX - body.offsetLeft) / k, (lastPointerCanvasY - body.offsetTop) / k)
  },
  playClip(clip, side) { player.custom(clip, side) },
  hopScale: () => {
    const k = sizeScale(), base = Math.min(1.4, 1.55 / (k * k))
    // Above 150%, keep extra hop lift modest in screen px so tall ears and stretched tail clear the 96px frame.
    if (k <= 1.5) return base
    const screenHopPx = Math.max(4.2, 14.9 - (k - 1.5) * 30), cap = screenHopPx / (32 * (38 / 86) * k)
    return Math.min(base, cap)
  },
  catScale: sizeScale,
  strollDist: () => Number(cat.strollDist) || 140,
  surface: () => ({ left, minLeft: 0, maxLeft }),
  moveTo(nextLeft) {
    // Never fight the host or user's hand; only post non-settled positions so saved perch stays untouched.
    if (!active || !origin || carry.busy() || body.hasAttribute('data-carry') || reduced || reducedMotion.matches) return
    const x = Math.max(0, Math.min(maxLeft, nextLeft))
    left = x
    perch.layout(x, maxLeft, 0)
    window.parent.postMessage({ type: 'cindy:pet-position', left: x, lift: 0 }, origin)
  },
  playReaction(name, side) { player.playAs(name, side) },
  stopMotion() { player.customStop() },
})
let huntRaf = 0, huntPrev = 0
function huntLoop(t: number) {
  huntRaf = 0
  if (!hunt.running || !active) return
  const dt = huntPrev ? Math.min(64, Math.max(1, t - huntPrev)) : 16.7
  huntPrev = t
  hunt.checkOwnership(!body.dataset.reaction || HUNT_OWNED_REACTIONS.has(body.dataset.reaction))
  hunt.advance(dt)
  if (hunt.running && active) huntRaf = requestAnimationFrame(huntLoop)
}
function ensureHuntLoop() {
  if (!huntRaf && hunt.running && active) { huntPrev = 0; huntRaf = requestAnimationFrame(huntLoop) }
}
const huntIdleTimer = window.setInterval(() => {
  if (!active || hunt.running) return
  hunt.advance(250)
  ensureHuntLoop()
}, 250)
window.addEventListener('pagehide', () => { window.clearInterval(huntIdleTimer); cancelAnimationFrame(huntRaf); hunt.dispose() }, { once: true })

function refresh() {
  if (!open) return
  // The focus may have changed since the one under way was sent.
  if (reading) { again = true; return }
  reading = true; again = false
  void reader.refresh(() => {
    lastRead = performance.now()
    return host.snapshot(focused)
  }, ({value:saved,perch:position,morning,leased:granted}) => {
    reading = false; leased = granted
    if (leased) {
      fastClaims = 2; window.clearTimeout(fastTimer); fastTimer = 0
      stretched = morning
      const previous = cat
      if (previous.pet !== saved.pet) hunt.interrupt('lost')
      cat = saved
      if (!sameProfile(previous, saved)) clothes.wear(saved)
      applySize()
      setActive(true)
      perch.sync(position)
      snapshotReady=true; present()
    } else {
      setActive(false)
      if (open && focused && fastClaims < 2) {
        window.clearTimeout(fastTimer)
        fastTimer = window.setTimeout(() => { fastTimer = 0; refresh() }, fastClaims++ ? 300 : 120)
      }
    }
    if (again) refresh()
  },()=>{
    reading = false
    if (leased) { snapshotReady=true; present() }
    if (again) refresh()
  })
}
function greetDay() {
  if (!early() || stretched === undefined || stretched === today() || !player.morning()) return
  stretched = today()
  void host.morning().catch(() => {})
}
function place(x: number, y: number, settled = false) {
  if (!active || !origin || reduced || reducedMotion.matches || !Number.isFinite(x) || !Number.isFinite(y)) return
  const nextLift=clamp(-y,minY,maxY)
  if(nextLift===0)airborne=false // A zero layout during contact or rebound is normal.
  window.parent.postMessage({ type: 'cindy:pet-position', left: settled ? clamp(x,0,maxLeft) : clamp(x,minX,maxX), lift: nextLift, settled }, origin)
}
const carry = winterCatCarry(body, {
  look: player.pose, gesture:player.carry, deferredPosition:true,
  scale: sizeScale,
  reduced: () => reduced,
  inBounds: x => x >= minX && x <= maxX,
  land() {
    // The host owns the frame. Moving the scruff or rotating the SVG must
    // never change the horizontal coordinate chosen by the pointer.
    target=clamp(left,0,maxLeft)
    anchored=target===left
    airborne=lift!==0
    return target
  },
  position(x, y, falling) {
    if (falling && target !== null) {
      // The frame is moved by the parent on its next RAF. Hand off the painted
      // scruff offset over several frames, including the change of rotation pivot.
      if (!releaseAt) {
        releaseAt = performance.now()
        offsetX = target+x-left; offsetY = y+lift
      }
      const remain = Math.max(0, 1-(performance.now()-releaseAt)/85)
      dx = anchored ? x : offsetX*remain; dy = offsetY*remain
      place(anchored ? target : target+x-dx, y-dy)
    } else {
      // 宿主拖动整个 iframe，内部只补偿抓点移向后颈的偏移。
      dx = clamp(x-left,-12,12); dy = clamp(y+lift,-10,0)
    }
    body.style.translate = dx+'px '+dy+'px'
  },
  onSettle(completed) {
    if (completed && target !== null) {
      const finalLeft=clamp(target,0,maxLeft)
      perch.expect(finalLeft)
      place(finalLeft, 0, true)
    }
    target = null; airborne=false; dx=dy=releaseAt=0
    if (active) player.rest()
  },
})
function stopCarry() { lastDrag=null; down = target = null; carry.stop() }
// Without WebGL or the lease nothing is drawn. The host then stops catching clicks for the
// cat, until it is back. A reconnected host has forgotten, so each layout repeats it.
let away = false
function announce(repeat = false) {
  const absent = body.hasAttribute('data-absent') || !active
  if (!open || !origin || absent === away && !(absent && repeat)) return
  away = absent
  window.parent.postMessage({ type: 'cindy:pet-visibility', visible: !absent }, origin)
}
body.addEventListener('presence', () => announce())
/** The pet comes to this page, or has gone to another one. */
function setActive(next: boolean) {
  if (next === active) return
  active = next
  // The host answers a page that shows itself again with a layout. Until then its position is out of date.
  if (!active || away) caughtUp=false
  perch.visible(active)
  if (!active) {
    nearStop=-Infinity
    cancelAnimationFrame(firstPaint);firstPaint=0
    stopCarry(); label.textContent = ''; mount.style.transition='none'; mount.style.opacity='0'
    hunt.interrupt('hidden')
  }
  player.visible(active)
  announce(true)
  present()
}
/** Returns once another page can have the pet, if it was here. */
function setVisible(visible: boolean, inFront: boolean) {
  const turned = visible !== open
  if (!turned && inFront === focused) return
  open = visible; focused = inFront
  window.clearTimeout(claim)
  window.clearTimeout(fastTimer); fastTimer = 0
  if (!open) {
    window.clearInterval(poll)
    reading = again = false; reader.invalidate()
    const held = leased
    leased = false; setActive(false)
    return held ? host.release() : undefined
  }
  if (turned) {
    fastClaims = 0
    announce(true); refresh()
    poll = window.setInterval(refresh, 2500)
  } else if (leased) {
    refresh()
    // By then the window that has the focus now has asked for it.
    if (!focused) claim = window.setTimeout(refresh, 350)
  } else if (focused) claim = window.setTimeout(refresh, 150) // not for a window that is only passed through
}
const host = bridge(true, (visible, nextLocale, inFront) => { locale = nextLocale; void setVisible(visible, inFront) }, () => {
  const released = setVisible(false, false)
  stopCarry(); clothes.remove(); label.remove()
  return released
})
function status(value?: { state: string, x: number, y: number }) {
  const k = sizeScale()
  const look = value?.state === 'waiting' && Number.isFinite(value.x) && Number.isFinite(value.y)
    ? { x: (value.x - left - body.offsetLeft) / k, y: value.y / k + 37 + lift } : null
  player.status(look, value?.state === 'working')
}
window.addEventListener('message', message => {
  const { source, data } = message
  if (source !== window.parent || data?.type !== 'cindy:composer-pet' || data.version !== 1) return
  const event = data.event
  if (!event || (origin !== undefined && message.origin !== origin)) return
  if (event.kind === 'layout') {
    // The host reports the rendered surface size. Main chat, partner DM and
    // compact layouts can apply a CSS scale, so the values are not always the
    // manifest's nominal 88×84. Coordinates are already local to that
    // rendered surface. Reject only malformed or unusably small layouts.
    if (!Number.isFinite(event.width) || !Number.isFinite(event.height) ||
        event.width < 24 || event.height < 24 || !Number.isFinite(event.left)) return
    origin = message.origin
    left = event.left
    lift = Number.isFinite(event.lift) ? event.lift : 0
    maxLeft = Number.isFinite(event.maxLeft) ? Math.max(0,event.maxLeft) : 0
    perch.layout(left,maxLeft,lift)
    minX = Number.isFinite(event.minDragLeft) ? event.minDragLeft : 0
    maxX = Number.isFinite(event.maxDragLeft) ? event.maxDragLeft : maxLeft
    minY = Number.isFinite(event.minLift) ? event.minLift : 0
    maxY = Number.isFinite(event.maxLift) ? event.maxLift : Infinity
    // A hidden parent resets capture and lands locally, but live() suppresses
    // cancel/land. Its next grounded layout supersedes an airborne RAF. Do not
    // let the old flight send further positions to an already idle surface.
    if (airborne && event.lift===0 && maxY>0 && minY<0 && !event.reducedMotion) {
      perch.cancel();stopCarry()
    }
    if (target!==null && anchored && maxLeft>0) {
      // A narrower drag area may have clamped the real iframe. Never send it
      // back to an off-screen target when the area grows again.
      target=clamp(target,minX,maxX)
    }
    composerHeight = Number.isFinite(event.composerHeight) ? event.composerHeight : 0
    reduced = event.reducedMotion === true
    if (reduced && !carry.held()) stopCarry()
    player.motion(reduced)
    floor=event.height-(Number.isFinite(event.overhang) ? event.overhang : 0); wide=event.width
    activity(event.activity); caughtUp=active
    if (hunt.running && (taskState !== 'idle' || reduced)) hunt.interrupt('task')
    status(event.status)
    present()
    announce(true)
    return
  }
  if (event.kind === 'activity') {
    activity(event.state, event.reset === true)
    if (hunt.running && taskState !== 'idle') hunt.interrupt('task')
    return
  }
  if (!origin || !active) return
  // Validate before touching coordinates or the flight. v1 has no gesture id.
  // The host can end a flight early if the user turns reduced motion on.
  if (event.kind === 'land') {
    const forced=carry.busy() && !carry.held() && (reduced || reducedMotion.matches ||
      performance.now()-releaseAt>=HOST_LAND_MS-50)
    if ((carry.busy() && !forced) || !perch.land(event.left,forced)) return
    left=event.left; lift=0; carry.landed()
    return
  }
  if (event.kind==='up' || event.kind==='drop') {
    // The surface emits one last drag before up/drop. A mismatched release
    // must not consume the current press, even if its coordinates are valid.
    if (!carry.held()) {
      if(event.kind==='up'){down=null;perch.up();player.press(null)}
      return
    }
    if (!lastDrag || !Number.isFinite(event.left) || !Number.isFinite(event.lift) ||
        Math.abs(event.left-lastDrag.left)>.5 || Math.abs(event.lift-lastDrag.lift)>.5) return
    down=null
    if (!(event.kind==='up' ? perch.up() : perch.drop())) return
    left=lastDrag.left; lift=lastDrag.lift; lastDrag=null
    if (reduced) perch.expect(clamp(left,0,maxLeft))
    carry.release(left+dx,-lift+dy)
    return
  }
  if (event.kind==='drag' && !carry.held()) return
  if (Number.isFinite(event.left)) left = event.left
  if (Number.isFinite(event.lift)) lift = event.lift
  const sizeK = sizeScale()
  const x = Number.isFinite(event.x) ? (event.x - body.offsetLeft) / sizeK : 19
  const y = Number.isFinite(event.y) ? (event.y - body.offsetTop) / sizeK : 19
  // Unscaled CSS px offset from body top-left for carry/drag physics.
  const rawX = Number.isFinite(event.x) ? event.x - body.offsetLeft : 19
  const rawY = Number.isFinite(event.y) ? event.y - body.offsetTop : 19
  switch (event.kind) {
    case 'enter':
      pointerFresh = true
      if (Number.isFinite(event.x)) {
        lastPointerCompX = (Number.isFinite(event.left) ? event.left : left) + event.x
        if (Number.isFinite(event.y)) lastPointerCanvasY = event.y
      }
      if (performance.now() - lastRead > 1000) void refresh()
      if (!hunt.running) { player.move(x, y); greetDay() }; break
    case 'pointer':
      pointerFresh = true
      if (Number.isFinite(event.x)) {
        lastPointerCompX = (Number.isFinite(event.left) ? event.left : left) + event.x
        if (Number.isFinite(event.y)) lastPointerCanvasY = event.y
      }
      if (event.y>=floor && event.y<=floor+composerHeight && left+event.x>=maxLeft+wide-STOP_WIDTH) nearStop=performance.now()
      if (!hunt.running) { player.move(x, y); greetDay() }; break
    case 'exit': label.textContent = ''; break
    case 'cancel': pointerFresh = false; hunt.interrupt('touch'); perch.cancel(); stopCarry(); player.reset(); break
    case 'leave': pointerFresh = false; label.textContent = ''; if (!carry.busy()) player.leave(); break
    case 'down':
      hunt.interrupt('touch')
      reveal()
      if (carry.busy()) stopCarry()
      perch.press(left); down = {x: rawX, y: rawY}; if (!body.hasAttribute('data-napping')) player.wake(); player.press({x, y}); break
    case 'tap': case 'doubletap': hunt.interrupt('touch'); player.tap(event.kind, x, y); break
    case 'contextmenu': player.pulse('context-menu', 420); break
    case 'menu':
      if (event.id === 'size-up' || event.id === 'size-down') {
        const current = Number(cat.catSize)
        const next = clamp(current + (event.id === 'size-up' ? 10 : -10), 80, 180)
        if (next !== current) {
          const patch = { catSize: String(next) }
          cat = { ...cat, ...patch }
          applySize()
          void host.store.write(patch).catch(() => {})
        }
      }
      if (event.id === 'stretch-now') {
        if (body.hasAttribute('data-napping')) player.wake()
        if (hunt.stretch()) ensureHuntLoop()
      }
      if (event.id === 'hunt-now') {
        if (body.hasAttribute('data-napping')) player.wake()
        if (hunt.manual()) ensureHuntLoop()
      }
      if (event.id === 'stroll-now') {
        if (body.hasAttribute('data-napping')) player.wake()
        if (hunt.stroll()) ensureHuntLoop()
      }
      if (event.id === 'wardrobe') void host.open().catch(() => {
        if (active) label.textContent = copyFor(locale).openSettings
      })
      break
    case 'dragstart':
      hunt.interrupt('touch')
      lastDrag=null
      perch.drag()
      label.textContent = ''
      // dragstart already crossed the movement threshold, but its iframe has not moved.
      target = null; releaseAt=0
      carry.grab(left, -lift, left + (down?.x ?? rawX), (down?.y ?? rawY) - lift)
      down=null
      break
    case 'drag': lastDrag={left,lift}; carry.point(left + rawX, rawY - lift); break
    case 'typing':
      lastTypingAt = performance.now()
      hunt.interrupt('typing')
      player.typing(Number.isFinite(event.caret)
        ? { x: (event.caret - left - body.offsetLeft) / sizeK, y: 37 + composerHeight * .25 / sizeK } : null); break
    case 'status': status(event.status); break
  }
}, { signal: host.signal })
void host.connect().catch(() => { label.textContent = copyFor(locale).offline })
