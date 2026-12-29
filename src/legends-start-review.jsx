import React,{useMemo,useState} from 'react'
import { angleScale,backCue,degrees,progressStartLevel,sweepCue } from '../shared/legends-entry.js'
import { strokeName } from '../shared/legends-player.js'
import { standardTechnique } from '../shared/legends-technique.js'
import { usePublished } from './legends-studio-context.js'
import StartPlayback from './legends-start-playback.jsx'
import TurnReview from './legends-turn-review.jsx'
import UnderwaterReview from './legends-underwater-review.jsx'
import './legends-start-review.css'

const date=new Intl.DateTimeFormat('sv-SE',{day:'numeric',month:'short',year:'numeric',timeZone:'Europe/Stockholm'})

// Only mount one WebGL player at a time across all comparisons.
export default function StartReview({first,firstBack,...props}){
  const [active,select]=useState(null)
  return <>
    {[false,true].map(back=><Review key={String(back)} {...props} back={back}
      first={back?firstBack:first} open={active===back} toggle={()=>select(active===back?null:back)}/>)}
    <TurnReview {...props} open={active==='turn'} toggle={()=>select(active==='turn'?null:'turn')}/>
    <UnderwaterReview {...props} open={active==='under'} toggle={()=>select(active==='under'?null:'under')}/>
  </>
}

function Review({model,growth,now,previous,first,period,label,train,back,open,toggle}){
  const [mode,choose]=useState('now')
  const swimmer=useMemo(()=>({...model,careerGrowth:growth}),[model,growth])
  const saved=period==='start'&&first
  const kind=back?'ryggstart':'pallstart'
  const title='Min '+kind
  const favorite=['breaststroke','butterfly'].includes(model.favoriteStroke)?model.favoriteStroke:'freestyle'
  const stroke=back?'backstroke':first?.stroke??favorite
  const settings=usePublished('technique')?.value?.[stroke]
  const angle=saved?saved.angle:angleScale(back,settings).target
  const earlier=saved?saved.startLevel:progressStartLevel(previous)
  const current=progressStartLevel(now)
  const key=back?'backPeak':'sweepPeak'
  const peak=settings?.[key]??standardTechnique[key]
  const full=back?'Full båge':'Fullt svep'
  const before=saved?'Första sparade':period==='start'?'Grundnivå':label
  const options=[['before',before,earlier],['now','Idag',current],['full',full,peak]]
  const level=options.find(([key])=>key===mode)[2]
  return <section className="lp-flight" aria-label={title}>
    <div className="lp-flight-head">
      <div>
        <small>Startnivå · {strokeName(stroke)}</small>
        <h3>{title} <strong>{earlier} → {current}</strong></h3>
      </div>
      <button type="button" aria-expanded={open} onClick={toggle} aria-label={(open?'Stäng 3D':'Jämför i slowmotion')+' · '+title}>
        {open?'Stäng 3D':'Jämför i slowmotion'}</button>
    </div>
    {open&&<div className="lp-flight-review">
      <div className="lp-flight-notes">
        <div className="lp-flight-modes" role="group" aria-label="Välj start att visa">
          {options.map(([key,title,points])=><button type="button" key={key} aria-pressed={key===mode} onClick={()=>choose(key)}>
            {title}<b>{points} p</b>
          </button>)}
        </div>
        <p className="lp-flight-cue" aria-live="polite">{back?backCue(level,settings):sweepCue(level,settings)}</p>
        <p>{saved?'Första sparade '+kind+'en den '+date.format(saved.at)+' återskapas med din dåvarande nivå.':
          period==='start'?'Grundnivån är simulerad. Din första genomförda '+kind+' i 3D-träningen sparas här.':
          'Den tidigare starten simuleras med dina poäng från periodens början.'}
          {' '}Alla lägen visar dagens avatar och inställningar med samma {back?'bålvinkel':'ingångsvinkel'} på {degrees(angle)}.</p>
        <p>Pausa och växla mellan nivåerna. {full} är en förhandsvisning.</p>
        <p>Starter, explosivitet och teknik bygger din startnivå. Starter väger tyngst.</p>
        <button type="button" className="sc-quiet" onClick={()=>train(stroke)}>Träna {kind} →</button>
      </div>
      <StartPlayback key={stroke} model={swimmer} stroke={stroke} settings={settings} angle={angle} level={level}/>
    </div>}
  </section>
}
