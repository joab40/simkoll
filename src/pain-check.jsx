import React, { useState } from 'react'
import { painLabels, validPain } from '../shared/checkin-pain.js'
import './pain-check.css'

const limbs = {
  shoulder: 'M75 52 Q49 53 48 78 L61 83 L69 70Z',
  arm: 'M48 78 L61 83 L51 113 L38 109 Q39 92 48 78Z',
  elbow: 'M38 109 L51 113 L47 128 L32 124Z',
  forearm: 'M32 124 L47 128 Q45 141 35 157 L25 154 Q26 135 32 124Z',
  wrist: 'M25 154 L35 157 L32 169 L21 166Z',
  hand: 'M21 166 L32 169 L32 184 Q29 186 28 178 L23 193 Q17 198 14 188 L16 176Z',
  hip: 'M68 130 L76 139 L69 171 L59 169 Q60 145 68 130Z',
  thigh: 'M59 169 L69 171 L87 176 Q89 201 82 230 L63 230Z',
  knee: 'M63 230 L82 230 L81 251 L62 251Z',
  ankle: 'M60 305 L74 305 L73 327 L59 327Z',
}

function Swimmer({ front, areas, toggle }) {
  const view = front ? 'front' : 'back'
  const center = {
    head: 'M72 23 Q71 2 90 2 Q109 2 108 23 L105 34 Q90 54 75 34Z',
    neck: 'M80 39 Q90 48 100 39 L101 49 L108 53 Q90 78 72 53 L79 49Z',
    ...(front ? {
      chest: 'M74 52 Q90 76 106 52 L119 83 L114 99 L66 99 L61 83Z',
      belly: 'M66 99 H114 L112 130 L104 139 H76 L68 130Z',
    } : {
      upper: 'M74 52 Q90 76 106 52 L100 99 H80Z',
      lower: 'M66 99 H114 L112 130 L104 139 H76 L68 130Z',
    }),
  }
  const sides = {
    ...limbs,
    ...(front ? {
      groin: 'M76 139 H90 V170 L87 176 L69 171Z',
      foot: 'M59 327 H73 L75 343 Q74 350 49 347 Q44 344 52 338Z',
    } : {
      blade: 'M74 52 L80 99 H66 L61 83Z',
      glute: 'M76 139 H90 V170 L87 176 L69 171Z',
      heel: 'M59 327 H73 V339 H55Z',
      foot: 'M55 339 H73 L75 346 Q74 353 49 350 Q43 346 55 339Z',
    }),
    [front ? 'shin' : 'calf']: 'M62 251 H81 Q85 268 74 305 H60 Q54 265 62 251Z',
  }
  function regions(paths, side = '') {
    return Object.entries(paths).map(([part, d]) => {
      const key = [view, side, part].filter(Boolean).join('-')
      const suit = ['chest','belly','upper','lower','blade','hip','groin','glute','thigh'].includes(part)
      return <path key={key} d={d} data-area={key} onClick={() => toggle(key)}
        fill={Object.hasOwn(areas, key) ? '#ff7854' : suit ? '#116477' : '#9dcdc9'}>
        <title>{painLabels[key]}</title>
      </path>
    })
  }
  return <div><strong>{front ? 'Framsida' : 'Baksida'}</strong>
    <svg viewBox="0 0 180 356" aria-hidden="true" stroke="#f5fffe" strokeWidth="1.25" strokeLinejoin="round">
      {regions(center)}
      {regions(sides, front ? 'right' : 'left')}
      <g transform="translate(180 0) scale(-1 1)">{regions(sides, front ? 'left' : 'right')}</g>
      <g pointerEvents="none" stroke="none" fill="#103844">
        <path d="M71 22 Q71 1 90 1 Q109 1 109 22 Q90 14 71 22"/>
        <path d="M74 15 Q90 8 106 15" fill="none" stroke="#c3ef52" strokeWidth="3"/>
        {front && <path d="M72 23 Q90 21 108 23 L104 29 Q95 33 92 26 H88 Q85 33 76 29Z"/>}
        <path d="M64 87 Q82 128 65 164 L68 222 M116 87 Q98 128 115 164 L112 222" stroke="#64e3d4" fill="none" strokeWidth="3"/>
        <path d="M63 223 H83 M97 223 H117" stroke="#c3ef52" strokeWidth="4"/>
        <text x="20" y="61">{front ? 'H' : 'V'}</text><text x="150" y="61">{front ? 'V' : 'H'}</text>
      </g>
    </svg>
  </div>
}

const descriptions = ['Knappt märkbart', 'Lite ont', 'Lite ont', 'Måttligt ont', 'Måttligt ont', 'Ganska mycket ont', 'Mycket ont', 'Mycket ont', 'Extremt ont', 'Värsta tänkbara smärta']

export function PainCheck({ value, onDone, editing = false }) {
  const [areas, setAreas] = useState(value ?? {})
  const keys = Object.keys(areas)
  const [open, setOpen] = useState(keys.length > 0)
  function toggle(key) {
    setAreas(current => {
      const next = { ...current }
      if (Object.hasOwn(next, key)) delete next[key]
      else next[key] = null
      return next
    })
  }
  return <div className="pain-check">
    <div className="pain-choice">
      <button type="button" className="secondary-button" onClick={() => onDone({})}>Nej</button>
      <button type="button" className="secondary-button" aria-expanded={open} onClick={() => setOpen(!open)}>Ja, visa var</button>
    </div>
    {open && <>
      <p>Tryck på ett eller flera ställen. H och V är din egen höger och vänster.</p>
      <div className="pain-map">{[true, false].map(front => <Swimmer key={String(front)} front={front} areas={areas} toggle={toggle}/>)}</div>
      <select aria-label="Lägg till kroppsdel" value="" onChange={event => toggle(event.target.value)}>
        <option value="" disabled>+ Välj i lista för små områden</option>
        {['front','back'].map(view => <optgroup key={view} label={view === 'front' ? 'Framsida' : 'Baksida'}>
          {Object.entries(painLabels).filter(([key]) => key.startsWith(view) && !keys.includes(key))
            .map(([key, label]) => <option key={key} value={key}>{label}</option>)}
        </optgroup>)}
      </select>
      <div aria-live="polite">{keys.length > 0 && <p>Hur ont gör det? Ange styrka för varje ställe ({keys.length}).</p>}</div>
      {keys.map(key => {
        const score = areas[key]
        const rate = event => {
          const rating = Number(event.currentTarget.value)
          setAreas(current => ({ ...current, [key]: rating }))
        }
        return <div key={key} className="pain-rating">
          <div><strong>{painLabels[key]}</strong><button type="button" aria-label={'Ta bort ' + painLabels[key]} onClick={() => toggle(key)}>Ta bort</button></div>
          <output>{score ? score + '/10 · ' + descriptions[score - 1] : 'Välj 1–10'}</output>
          <input type="range" min="1" max="10" step="1" aria-label={'Smärta ' + painLabels[key]}
            aria-valuetext={score ? score + ' av 10, ' + descriptions[score - 1] : 'Ej valt'}
            value={score ?? 1} onChange={rate} onClick={rate} onKeyUp={e => { if (['Home','ArrowLeft','ArrowDown'].includes(e.key)) rate(e) }}
            style={{ '--strength': ((score ?? 1) - 1) / 9 * 100 + '%' }}/>
          <div><small>1 · Knappt märkbart</small><small>10 · Värsta tänkbara</small></div>
        </div>
      })}
      <p>Berätta gärna direkt för tränaren också. Ingen automatisk notis skickas.</p>
      <button type="button" className="primary-button" disabled={!keys.length || !validPain(areas)} onClick={() => onDone(areas)}>{editing ? 'Använd markeringarna' : 'Fortsätt →'}</button>
    </>}
    <button type="button" className="text-button" onClick={() => onDone(undefined)}>{editing ? 'Rensa svar om smärta' : 'Hoppa över'}</button>
  </div>
}
