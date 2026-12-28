import React,{useMemo,useState} from 'react'
import { strokeName } from '../shared/legends-player.js'
import { strokes } from '../shared/legends-special.js'
import { flipTurn,progressTurnLevel } from '../shared/legends-turn.js'
import { usePublished } from './legends-studio-context.js'
import { practiceLane,turnMetrics } from './legends-arena/practice-lane.js'
import TurnPlayback,{exitLabel,seconds,speedLabel} from './legends-turn-playback.jsx'

const date=new Intl.DateTimeFormat('sv-SE',{day:'numeric',month:'short',year:'numeric',timeZone:'Europe/Stockholm'})

export default function TurnReview({model,growth,now,previous,firstTurns,period,label,trainTurn,open,toggle}){
  const [stroke,setStroke]=useState(()=>strokes.find(s=>firstTurns?.[s])||
    (strokes.includes(model.favoriteStroke)?model.favoriteStroke:'freestyle'))
  const [mode,choose]=useState('now')
  const swimmer=useMemo(()=>({...model,careerGrowth:growth}),[model,growth])
  const settings=usePublished('technique')?.value?.[stroke]
  const saved=period==='start'&&firstTurns?.[stroke]
  const earlier=saved?saved.turnLevel:progressTurnLevel(previous)
  const current=progressTurnLevel(now)
  const before=saved?'Första sparade':period==='start'?'Grundnivå':label
  const options=[['before',before,earlier],['now','Idag',current],['full','Full nivå',settings?.turnPeak??100]]
  const level=options.find(([key])=>key===mode)[2]
  return <section className="lp-flight" aria-label="Min vändning">
    <div className="lp-flight-head">
      <div>
        <small>Vändningsnivå · {strokeName(stroke)}</small>
        <h3>Min vändning <strong>{earlier} → {current}</strong></h3>
      </div>
      <button type="button" aria-expanded={open} onClick={toggle} aria-label={(open?'Stäng 3D':'Jämför i slowmotion')+' · Min vändning'}>
        {open?'Stäng 3D':'Jämför i slowmotion'}</button>
    </div>
    {open&&<>
      <div className="turn-strokes" role="group" aria-label="Välj simsätt för vändningen">
        {strokes.map(key=><button type="button" key={key} aria-pressed={key===stroke} onClick={()=>setStroke(key)}>
          {strokeName(key)}</button>)}
      </div>
      <div className="lp-flight-review">
        <div className="lp-flight-notes">
          <div className="lp-flight-modes" role="group" aria-label="Välj vändning att visa">
            {options.map(([key,title,points])=><button type="button" key={key} aria-pressed={key===mode} onClick={()=>choose(key)}>
              {title}<b>{points} p</b>
            </button>)}
          </div>
          <Comparison {...{swimmer,stroke,settings,earlier,current,before}}/>
          <p>{saved?'Första vändningen sparades '+date.format(saved.at)+'.':
            period==='start'?'Grundnivån är simulerad. Din första 3D-vändning i '+strokeName(stroke).toLowerCase()+' sparas här.':
            'Den tidigare nivån bygger på dina poäng vid periodens början.'}
            {' '}Jämförelsen använder dagens avatar och inställningar på samma testbana. Tiderna är simulerade.</p>
          <p>Pausa och växla nivå för att jämföra samma ögonblick. Vid 0 ms når {flipTurn(stroke)?'fötterna':'händerna'} väggen.
            Teknik och Gainz från vändningar väger lika.</p>
          {trainTurn&&<button type="button" className="sc-quiet" onClick={()=>trainTurn(stroke)}>Träna i Vändningsjakten →</button>}
        </div>
        <TurnPlayback key={stroke} model={swimmer} {...{stroke,settings,level}}/>
      </div>
    </>}
  </section>
}

function Comparison({swimmer,stroke,settings,earlier,current,before}){
  const lane=useMemo(()=>practiceLane(swimmer,stroke,settings,'Vändning').winner,[swimmer,stroke,settings])
  const from=turnMetrics(lane,earlier),to=turnMetrics(lane,current)
  const gain=from.section-to.section
  const rows=[['Rotation',t=>seconds(t.rotation)],['Fotkontakt',t=>seconds(t.contact)],
    ['Fart ut',t=>speedLabel(t.velocity)],['Utgångsvinkel',t=>exitLabel(t.angle)],['5 m in + 10 m ut',t=>seconds(t.section/100)]]
  return <div>
    <table className="turn-comparison">
      <thead><tr><th>Moment</th><th>{before}</th><th>Idag</th></tr></thead>
      <tbody>{rows.map(([name,value])=><tr key={name}><th scope="row">{name}</th>
        <td>{value(from)}</td><td>{value(to)}</td></tr>)}</tbody>
    </table>
    <p className="lp-flight-cue">{gain?seconds(Math.abs(gain)/100)+(gain>0?' snabbare':' långsammare')+' på 15 m':
      'Samma tid på 15 m'} i simuleringen.</p>
  </div>
}
