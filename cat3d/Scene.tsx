import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { localCat } from '../localCat.ts'
import type { Profile } from '../profile.ts'
import { stageOf } from './stages.ts'
import { WinterCatArt } from './WinterCatArt.tsx'
import './winter.css'

/** The pet on the edge of the name field, as it sits in the chat. Drag sideways to turn it, upwards to lift it. */
export function Scene({ cat, visible, label, hint, dark, happy }: { cat: Profile, visible: boolean, label: string, hint: string, dark: boolean, happy: boolean }) {
  const body = useRef<HTMLSpanElement>(null), room = useRef<HTMLButtonElement>(null)
  const local = useRef<ReturnType<typeof localCat>>(null), [turned, setTurned] = useState(false)
  const turn = (by?: number) => { stageOf(body.current!).turn(by); if (by) setTurned(true) }
  useEffect(() => {
    const abort = new AbortController(), cat = local.current = localCat(body.current!, room.current!, turn)
    // Wherever the pointer goes on the page, the cat keeps an eye on it.
    window.addEventListener('pointermove', event => {
      if (!room.current!.contains(event.target as Node) && !cat.carry.busy()) cat.player.move(...cat.point(event))
    }, { signal: abort.signal })
    document.documentElement.addEventListener('pointerleave', () => cat.player.leave(), { signal: abort.signal })
    return () => { abort.abort(); cat.dispose() }
  }, [])
  useEffect(() => local.current!.visible(visible), [visible])
  const base = useRef<{ left: number, width: number, height: number } | null>(null)
  useLayoutEffect(() => {
    const el = body.current
    if (!el) return
    const s = cat.pet === 'cat' ? Number(cat.catSize) / 100 || 1 : 1
    if (Math.abs(s - 1) < 1e-6) {
      if (el.style.width || el.style.height || el.style.left) {
        el.style.width = ''; el.style.height = ''; el.style.left = ''
        window.dispatchEvent(new Event('resize'))
      }
      base.current = null
      return
    }
    if (!base.current) base.current = { left: el.offsetLeft, width: el.offsetWidth, height: el.offsetHeight }
    const b0 = base.current, originX = 41 * 38 / 86
    const newW = b0.width * s, newH = b0.height * s
    // Keep foot anchor horizontally centered relative to the stage's 50% line (responsive on resize).
    const newOffsetFromCenter = originX * (newW / 38) - originX * (b0.width / 38)
    el.style.width = `${newW}px`
    el.style.height = `${newH}px`
    el.style.left = `calc(50% - 42px + ${newOffsetFromCenter.toFixed(2)}px)`
    window.dispatchEvent(new Event('resize'))
  }, [cat.catSize, cat.pet])
  useEffect(() => { if (happy) { stageOf(body.current!).front(); local.current!.player.tap('doubletap') } }, [happy])
  return <button className="landscape" type="button" aria-label={label} ref={room} onKeyDown={event => {
    const way = { ArrowLeft: -1, ArrowRight: 1 }[event.key]
    if (way) { event.preventDefault(); turn(way*.2); turn() }
  }}>
    <span className="winter-mascot portrait" ref={body} data-show><WinterCatArt cat={cat} dark={dark}/></span>
    <small className="hint" aria-hidden="true" hidden={turned}>{hint}</small>
  </button>
}
