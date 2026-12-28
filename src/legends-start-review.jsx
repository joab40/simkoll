import React,{useMemo,useState} from 'react'
import { angleScale,degrees,progressStartLevel,sweepCue } from '../shared/legends-entry.js'
import { strokeName } from '../shared/legends-player.js'
import { standardTechnique } from '../shared/legends-technique.js'
import { usePublished } from './legends-studio-context.js'
import StartPlayback from './legends-start-playback.jsx'
import './legends-start-review.css'

const date=new Intl.DateTimeFormat('sv-SE',{day:'numeric',month:'short',year:'numeric',timeZone:'Europe/Stockholm'})

export default function StartReview({model,growth,now,previous,first,period,label,train}){
  const [open,toggle]=useState(false)
  const [mode,choose]=useState('now')
  const swimmer=useMemo(()=>({...model,careerGrowth:growth}),[model,growth])
  const saved=period==='start'&&first
  const favorite=['breaststroke','butterfly'].includes(model.favoriteStroke)?model.favoriteStroke:'freestyle'
  const stroke=first?.stroke??favorite
  const settings=usePublished('technique')?.value?.[stroke]
  const angle=saved?saved.angle:angleScale(false,settings).target
  const earlier=saved?saved.startLevel:progressStartLevel(previous)
  const current=progressStartLevel(now)
  const peak=settings?.sweepPeak??standardTechnique.sweepPeak
  const before=saved?'Första sparade':period==='start'?'Grundnivå':label
  const options=[['before',before,earlier],['now','Idag',current],['full','Fullt svep',peak]]
  const level=options.find(([key])=>key===mode)[2]
  return <section className="lp-flight" aria-label="Min pallstart">
    <div className="lp-flight-head">
      <div>
        <small>Startnivå · {strokeName(stroke)}</small>
        <h3>Min pallstart <strong>{earlier} → {current}</strong></h3>
      </div>
      <button type="button" aria-expanded={open} onClick={()=>toggle(!open)}>
        {open?'Stäng 3D':'Jämför i slowmotion'}</button>
    </div>
    {open&&<div className="lp-flight-review">
      <div className="lp-flight-notes">
        <div className="lp-flight-modes" role="group" aria-label="Välj start att visa">
          {options.map(([key,title,points])=><button type="button" key={key} aria-pressed={key===mode} onClick={()=>choose(key)}>
            {title}<b>{points} p</b>
          </button>)}
        </div>
        <p className="lp-flight-cue" aria-live="polite">{sweepCue(level,settings)}</p>
        <p>{saved?'Första sparade pallstarten den '+date.format(saved.at)+' återskapas med din dåvarande nivå.':
          period==='start'?'Grundnivån är simulerad. Din första genomförda pallstart i 3D-träningen sparas här.':
          'Den tidigare starten simuleras med dina poäng från periodens början.'}
          {' '}Alla lägen visar dagens avatar och inställningar med samma ingångsvinkel på {degrees(angle)}.</p>
        <p>Pausa och växla mellan nivåerna. Fullt svep är en förhandsvisning.</p>
        <p>Starter, explosivitet och teknik bygger din startnivå. Starter väger tyngst.</p>
        <button type="button" className="sc-quiet" onClick={()=>train(stroke)}>Träna pallstart →</button>
      </div>
      <StartPlayback key={stroke} model={swimmer} stroke={stroke} settings={settings} angle={angle} level={level}/>
    </div>}
  </section>
}
