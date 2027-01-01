import { ArrowUp, Plus } from 'lucide-react'
import { collars, furs, irises } from '../profile.ts'
import { copyFor, type LocaleCode } from '../locale.ts'
import { useDark } from '../useDark.ts'
import { useWardrobe } from '../useWardrobe.ts'
import type { Store } from '../bridge.ts'
import { Palette, SaveBar } from '../WardrobeParts.tsx'
import { CollarIcon } from './CollarIcon.tsx'
import { Slider } from '../Slider.tsx'
import { Scene } from './Scene.tsx'
import '../wardrobe.css'
import './wardrobe.css'

export type WardrobeProps = { store: Store, locale: LocaleCode, visible: boolean, preview?: boolean, detail?: 'local' | 'composer' }

/** Cookie's own wardrobe: one colorpoint longhair cat, with adjustable cloud ruff size and fur thickness. */
export function Wardrobe({ store, locale, visible, preview = false, detail }: WardrobeProps) {
  const copy = copyFor(locale), dark = useDark()
  const wardrobe = useWardrobe(store, visible), { cat: pet, edit, locked } = wardrobe
  const colors = { locale, visible: visible && !locked, custom: copy.custom }
  const sliderRow = (field: 'catSize' | 'bodyLength' | 'ruffSize' | 'ruffThick' | 'pupilSize' | 'strollDist', label: string, min: number, max: number, step = 5, unit = '%') =>
    <section className="wide" key={field}><h2>{label}</h2>
      <div className="size-control" data-field={field}>
        <Slider aria-label={label} min={min} max={max} step={step} disabled={locked} value={[Number(pet[field])]}
          onValueChange={([value]) => edit({ [field]: String(value) })} />
        <span className="size-value">{Number(pet[field])}{unit}</span>
      </div>
    </section>
  return <main lang={locale} className="studio-page">
    <header><h1>{copy.pageTitle}</h1></header>
    <form id="wardrobe" onSubmit={e => { e.preventDefault(); void wardrobe.save() }}>
      <div className="stage">
        <Scene cat={pet} label={copy.cat} hint={copy.turn} visible={visible} dark={dark} happy={wardrobe.status === 'saved'}/>
        <label className="composer">
          <Plus size={16} aria-hidden="true"/>
          <input id="nickname" aria-label={copy.name} maxLength={24} autoComplete="off" placeholder={copy.placeholder} disabled={locked}
            value={pet.nickname} onChange={e => edit({ nickname: e.target.value })}/>
          <i aria-hidden="true"><ArrowUp size={14}/></i>
        </label>
      </div>
      <fieldset disabled={locked}>
        {sliderRow('catSize', copy.size, 80, 180)}
        {sliderRow('bodyLength', copy.bodyLength, 70, 160)}
        {sliderRow('ruffSize', copy.ruffSize, 50, 150)}
        {sliderRow('ruffThick', copy.ruffThick, 50, 150)}
        {sliderRow('pupilSize', copy.pupilSize, 50, 200)}
        {sliderRow('strollDist', copy.strollDist, 40, 400, 10, 'px')}
        <section><h2>{copy.fur}</h2><Palette {...colors} label={copy.fur} values={furs} current={pet.fur} select={fur => edit({ fur })}/></section>
        <section><h2>{copy.eyes}</h2><Palette {...colors} className="irises" label={copy.eyes} values={irises} current={pet.eyes} select={eyes => edit({ eyes })}/></section>
        <section className="wide"><h2>{copy.collar}</h2><div className="cards" role="group" aria-label={copy.collar}>
          {collars.map((kind, i) => <button type="button" className="card" key={kind} title={copy.collars[i]} aria-pressed={pet.collar === kind}
            onClick={() => edit({ collar: kind })}><CollarIcon collar={kind}/><span>{copy.collars[i]}</span></button>)}
        </div></section>
      </fieldset>
    </form>
    <SaveBar wardrobe={wardrobe} copy={copy} visible={visible} preview={preview} detail={detail}/>
  </main>
}
