import React, { useLayoutEffect, useRef, useState } from 'react'
import { eyes, fabric, hair, paintSwimmer, skin } from './legends-sprite.js'
import './legends-avatar.css'

const initial = { build:0, skin:1, hair:0, hairColor:0, eyes:0, suit:0, pattern:0, color:0, goggles:1, cap:0, watch:1, fins:0 }
const options = {
  build:['Standard','Bredare axlar'], hair:['Knut','Kort','Lockigt','Långt'], suit:['Knälång','Kort','Med ärm'],
  pattern:['Blixt','Vågor','Prisma'], goggles:['Utan','Isblå','Guld','Violett'], cap:['Utan','Matchande','Marinblå'],
  watch:['Utan','Med klocka'], fins:['Utan','Med fenor'],
  skin:['Ljus','Persika','Gyllene','Brun','Mörk'], hairColor:['Blond','Brun','Svart','Röd','Lila','Silver'],
  eyes:['Blå','Grön','Brun','Gråviolett'], color:['Havsblå','Korall','Violett','Mint','Guld','Stål'],
}
const palettes = { skin, hairColor:hair, eyes, color:fabric }
const face = [22,1,68,64]
const torso = [16,60,80,70]
function loadModel(key) {
  try {
    const data = key && JSON.parse(localStorage.getItem(key))
    return Object.fromEntries(Object.entries(initial).map(([field,value]) =>
      [field, Number.isInteger(data?.[field]) && options[field][data[field]] ? data[field] : value]))
  } catch { return initial }
}

function Sprite({ model, crop }) {
  const ref = useRef(null)
  useLayoutEffect(() => paintSwimmer(ref.current, model, crop), [model,crop])
  return <canvas aria-hidden="true" ref={ref} />
}

const icons = {
  Utseende:'M16 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0 M4 21v-2a6 5 0 0 1 6-5h4a6 5 0 0 1 6 5v2z',
  Badkläder:'M6 3h3c0 6 6 6 6 0h3l1 7-2 4 2 7h-6l-1-4-1 4H5l2-7-2-4z',
  Utrustning:'M2 10q5-4 9 0v3q-1 4-6 3-3-1-3-6z M22 10q-5-4-9 0v3q1 4 6 3 3-1 3-6z M11 11h2',
  Slumpa:'M3 6h2c6 0 7 12 13 12h3m-3-3 3 3-3 3M3 18h2q2 0 4-3m6-7q1-2 3-2h3m-3-3 3 3-3 3',
  Ångra:'M8 5 3 10l5 5M3 10h11q7 0 7 5t-7 5h-3',
}
function Icon({ name }) {
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={icons[name]} /></svg>
}

export default function LegendsAvatar({ accountId }) {
  const key = accountId ? 'simkoll-legends-avatar-v1-' + accountId : null
  const [model, setModel] = useState(() => loadModel(key))
  const [history, setHistory] = useState([])
  const [tab, setTab] = useState('Utseende')
  const [status, setStatus] = useState('')
  function update(next, undo=false) {
    setHistory(items => undo ? items.slice(0,-1) : [...items.slice(-29), model])
    setModel(next)
    try {
      if (key) localStorage.setItem(key,JSON.stringify(next))
      setStatus(key ? 'Sparad i den här webbläsaren' : 'Sparas bara under testet')
    } catch { setStatus('Kunde inte spara lokalt') }
  }
  function shuffle() {
    const next = Object.fromEntries(Object.entries(options).map(([k,values]) => [k,Math.floor(Math.random()*values.length)]))
    update(next)
  }
  function choices(label,field,crop) {
    const colors = palettes[field]
    const uncover = field === 'hair' || field === 'hairColor'
    return <div className="sl-field" role="group" aria-label={label}>
      <div>{label}{field === 'hair' && model.cap !== 0 && <small>Hårval tar av mössan</small>}{colors && <small>{options[field][model[field]]}</small>}</div>
      <div className={colors ? 'sl-colors' : 'sl-options'}>
        {options[field].map((name,i) => {
          const selected = model[field] === i
          const next = {...model,[field]:i,...(uncover ? {cap:0} : {})}
          const color = colors?.[i]
          return <button type="button" key={name} title={name} aria-label={name} aria-pressed={selected}
            onClick={() => { if (!selected || (uncover && model.cap)) update(next) }} style={color ? {'--paint':Array.isArray(color) ? color[1] : color} : undefined}>
            {crop && <Sprite crop={crop} model={next} />}
            {!colors && name}
          </button>
        })}
      </div>
    </div>
  }
  return <section className="sl-studio" aria-label="Avatarstudio">
    <div className="sl-stage">
      <div className="sl-brand">SWIM <strong>LEGENDS</strong></div>
      <div className="sl-figure" role="img" aria-label={'Din simmare med ' + options.color[model.color].toLowerCase() + ' dräkt'}>
        <Sprite model={model} />
      </div>
      <div className="sl-tools">
        <button type="button" onClick={shuffle}><Icon name="Slumpa" />Slumpa</button>
        <button type="button" disabled={!history.length} onClick={() => update(history.at(-1),true)}><Icon name="Ångra" />Ångra</button>
      </div>
    </div>
    <div className="sl-panel">
      <div className="sl-tabs" role="group" aria-label="Anpassa simmaren">
        {['Utseende','Badkläder','Utrustning'].map(name =>
          <button type="button" key={name} aria-pressed={name===tab} onClick={() => setTab(name)}><Icon name={name} />{name}</button>)}
      </div>
      <div className="sl-items" key={tab}>
        {tab==='Utseende' && <>
          {choices('Kroppsform','build')}
          {choices('Hudton','skin')}
          {choices('Frisyr','hair',face)}
          {choices('Hårfärg','hairColor')}
          {choices('Ögonfärg','eyes')}
        </>}
        {tab==='Badkläder' && <>
          {choices('Modell','suit',torso)}
          {choices('Färg','color')}
          {choices('Mönster','pattern',torso)}
        </>}
        {tab==='Utrustning' && <>
          {choices('Simglasögon','goggles',face)}
          {choices('Badmössa','cap',face)}
          {choices('Sportklocka','watch')}
          {choices('Simfenor','fins')}
        </>}
      </div>
      <footer><span role="status">{status || 'Testläge · Bara för tränare'}</span>
        <button type="button" onClick={() => update(initial)}>Återställ</button>
      </footer>
    </div>
  </section>
}
