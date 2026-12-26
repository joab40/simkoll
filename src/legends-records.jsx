import { xpForLevel,careerStage,stageNames } from '../shared/legends-levels.js'
import React,{useState} from 'react'
import { eventLabel, kmTime, swimRace } from '../shared/legends-km-engine.js'
import { raceClasses } from '../shared/legends-special.js'
import { aquaBests } from '../shared/legends-aqua.js'
import { clubRecords, eventsByKey } from '../shared/legends-monitor.js'
import { favoriteStrokes, playerCategory, strokeName } from '../shared/legends-player.js'
import './legends-records.css'

// Practice is separate from the server roster and never submitted.
export function practiceResults(roster,me){
  const people=roster.map((p,i)=>{
    const stroke=favoriteStrokes[i%5]
    const raceClass=playerCategory(p.model)
    const model={...p.model,raceClass,favoriteStroke:stroke}
    const results=[25,50].flatMap(pool=>[100,200].map(distance=>{
      const style=stroke==='medley'&&distance<4*pool?'freestyle':stroke
      const {total}=swimRace({distance,stroke:style},pool,[{model,level:p.level}],()=>((i+pool+distance)%9+1)/10)
      return {key:pool+'-'+distance+'-'+style,total,source:pool===25?'Sundsvall Cup':'KM',
        date:pool===25?'2027-01-23':'2027-02-13'}
    }))
    const aqua=aquaBests(results.map(row=>({...row,raceClass,stage:careerStage(p.level)})))
    return {...p,model,results,aqua,mine:p.id===me,
      activity:['tour','academy',null,'club','racing','center',null,'home',null][i],
      card:{level:p.level,xp:xpForLevel(p.level),energy:45+i*6,coins:810-i*49}}
  })
  const classRecords={}
  for(const id of Object.keys(raceClasses)){
    const group=people.filter(p=>p.model.raceClass===id)
    classRecords[id]=clubRecords(group)
    for(const stage of Object.keys(stageNames))classRecords[id+'-'+stage]=clubRecords(group.filter(p=>careerStage(p.level)===stage))
  }
  return {people,records:clubRecords(people),classRecords}
}

export function RecordList({records,classRecords,recordsFrom,practice}){
  const [pool,change]=useState(25)
  const [stroke,choose]=useState('')
  const [raceClass,filter]=useState('')
  const visible=(raceClass?classRecords?.[raceClass]||[]:records).filter(({key})=>eventsByKey[key].pool===pool&&(!stroke||eventsByKey[key].stroke===stroke))
  return <section className="cr-list">
    <div className="lc-line">
      <div><small>Swim Legends · {practice?'Övningsläge':recordsFrom?'Tävlingar från '+recordsFrom:'Preliminära tider i betatestet'}</small><h3>Spelrekord</h3></div>
      <div className="lc-line">
        <div className="lc-toggle" role="group" aria-label="Bassänglängd">{[25,50].map(n=>
          <button type="button" aria-pressed={pool===n} key={n} onClick={()=>change(n)}>{n} m</button>)}</div>
        <select aria-label="Filtrera tävlingsklass" value={raceClass} onChange={e=>filter(e.target.value)}>
          <option value="">Alla klasser</option>
          {Object.entries(raceClasses).map(([id,label])=><optgroup key={id} label={label}>
            <option value={id}>{label} · Alla nivåer</option>
            {Object.entries(stageNames).map(([key,name])=><option key={key} value={id+'-'+key}>{label} · {name}</option>)}
          </optgroup>)}
        </select>
        <select aria-label="Filtrera simsätt" value={stroke} onChange={e=>choose(e.target.value)}>
          <option value="">Alla simsätt</option>
          {favoriteStrokes.map(s=><option key={s} value={s}>{strokeName(s)}</option>)}
        </select>
      </div>
    </div>
    <p>Klubbens bästa speltider från individuella lopp i KM och Sverigetouren. Vid lika tid delar simmarna rekordet. Testlopp och lagkapper räknas inte. Tiden stannar i klassen där loppet gick. Äldre resultat utan nivå finns kvar i totalen.</p>
    {!visible.length&&<p className="lc-note">Inga rekord här ännu. Klubbens första målgång i en gren sätter rekordet.</p>}
    {visible.map(({key,total,holders})=><div className="cr-row" key={key}>
      <b>{eventLabel(eventsByKey[key])}</b>
      <div>{holders.map((r,i)=><div key={i}>{r.nickname}<small>{r.source} · {r.date}{r.simulated&&' · Simulerat'}</small></div>)}</div>
      <strong>{kmTime(total)}</strong>
    </div>)}
  </section>
}
