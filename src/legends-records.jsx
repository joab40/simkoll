import React,{useState} from 'react'
import { eventLabel, kmTime } from '../shared/legends-km-engine.js'
import { clubRecords, eventsByKey } from '../shared/legends-monitor.js'
import { favoriteStrokes, strokeName } from '../shared/legends-player.js'
import './legends-records.css'

// Practice is separate from the server roster and never submitted.
export function practiceResults(roster){
  const people=roster.map((p,i)=>{
    const stroke=favoriteStrokes[i%5]
    const results=[25,50].flatMap(pool=>[100,200].map(distance=>({
      key:pool+'-'+distance+'-'+(stroke==='medley'&&distance<4*pool?'freestyle':stroke),
      source:pool===25?'Sundsvall Cup':'KM',date:pool===25?'2027-01-23':'2027-02-13',
      total:Math.round((distance/100)*(5724+134*(i%5)+29*i+pool*3+(distance===200?290:0))),
    })))
    return {...p,model:{...p.model,favoriteStroke:stroke},results,
      activity:['tour','academy',null,'club','racing','center',null,'home',null][i],
      card:{level:p.level,xp:(p.level-1)*250+76,energy:45+i*6,coins:810-i*49}}
  })
  return {people,records:clubRecords(people)}
}

export function RecordList({records,recordsFrom,practice}){
  const [pool,change]=useState(25)
  const [stroke,choose]=useState('')
  const visible=records.filter(({key})=>eventsByKey[key].pool===pool&&(!stroke||eventsByKey[key].stroke===stroke))
  return <section className="cr-list">
    <div className="lc-line">
      <div><small>Swim Legends · {practice?'Övningsläge':recordsFrom?'Tävlingar från '+recordsFrom:'Preliminära tider i betatestet'}</small><h3>Klubbrekord</h3></div>
      <div className="lc-line">
        <div className="lc-toggle" role="group" aria-label="Bassänglängd">{[25,50].map(n=>
          <button type="button" aria-pressed={pool===n} key={n} onClick={()=>change(n)}>{n} m</button>)}</div>
        <select aria-label="Filtrera simsätt" value={stroke} onChange={e=>choose(e.target.value)}>
          <option value="">Alla simsätt</option>
          {favoriteStrokes.map(s=><option key={s} value={s}>{strokeName(s)}</option>)}
        </select>
      </div>
    </div>
    <p>Klubbens bästa speltider från individuella lopp i KM och Sverigetouren. Vid lika tid delar simmarna rekordet. Testlopp och lagkapper räknas inte.</p>
    {!visible.length&&<p className="lc-note">Inga rekord här ännu. Klubbens första målgång i en gren sätter rekordet.</p>}
    {visible.map(({key,total,holders})=><div className="cr-row" key={key}>
      <b>{eventLabel(eventsByKey[key])}</b>
      <div>{holders.map((r,i)=><div key={i}>{r.nickname}<small>{r.source} · {r.date}</small></div>)}</div>
      <strong>{kmTime(total)}</strong>
    </div>)}
  </section>
}
