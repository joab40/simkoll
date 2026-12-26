import React,{useState} from 'react'
import { aquaRanking } from '../shared/legends-aqua.js'
import { eventsByKey } from '../shared/legends-monitor.js'
import { eventLabel, kmTime } from '../shared/legends-km-engine.js'
import { stageNames } from '../shared/legends-levels.js'
import { raceClasses } from '../shared/legends-special.js'
import { favoriteStrokes,strokeName } from '../shared/legends-player.js'
import './legends-aqua.css'

const filters=[
  ['category','Tävlingsklass','Alla klasser',Object.entries(raceClasses)],
  ['stage','Karriärsteg','Alla nivåer',Object.entries(stageNames)],
  ['stroke','Simsätt','Alla simsätt',favoriteStrokes.map(id=>[id,strokeName(id)])],
]

export default function AquaBoard({people,recordsFrom,practice}){
  const [selected,select]=useState({})
  const rows=aquaRanking(people,selected)
  const mine=rows.find(row=>row.mine)
  const higher=mine&&rows[mine.rank-2]
  return <section className="sl-aqua" aria-label="AQUA-toppen">
    <header>
      <div>
        <small>Swim Legends · {practice?'Övningsläge':recordsFrom?'Från '+recordsFrom:'Betatest'}</small>
        <h3>AQUA-toppen</h3>
        <p>Varje simmares bästa lopp i KM och Sverigetouren.</p>
      </div>
      {mine&&<div className="aq-mine">
        <small>Din placering</small>
        <strong>{mine.rank} av {rows.length} · {mine.points} p</strong>
        <span>{higher?(higher.points-mine.points)+' p till plats '+higher.rank:
          rows[1]?.rank===1?'Du delar ledningen!':'Du leder!'}</span>
      </div>}
    </header>
    <div className="aq-controls">
      <div role="group" className="lc-toggle" aria-label="Bassänglängd">{['','25','50'].map(pool=>
        <button key={pool} type="button" aria-pressed={(selected.pool||'')===pool}
          onClick={()=>select({...selected,pool})}>{pool?pool+' m':'Båda'}</button>)}</div>
      {filters.map(([id,label,all,options])=>
        <select key={id} aria-label={label} value={selected[id]||''} onChange={e=>select({...selected,[id]:e.target.value})}>
          <option value="">{all}</option>
          {options.map(([value,name])=><option key={value} value={value}>{name}</option>)}
        </select>)}
    </div>
    <div className="aq-info">
      <strong role="status">{rows.length} simmare</strong>
      <details>
        <summary>Så räknas AQUA-poängen</summary>
        <p>Vi jämför loppet med bastiden för samma gren, bassäng och tävlingsklass.
          Bastiden ger 1 000 poäng. Vi räknar alla speltider med <a href="https://www.worldaquatics.com/swimming/points" target="_blank" rel="noreferrer">World Aquatics tabell för 2026</a>.</p>
        <p>Den högsta poängen per avatar i ditt urval räknas. Lika poäng ger delad plats.
          Även simulerade tävlingslopp räknas. Testlopp, dueller, lagkapper och tider utan tävlingsklass ingår inte.</p>
      </details>
    </div>
    {!rows.length?<div className="lc-note">
      {Object.values(selected).some(Boolean)?<>Inga lopp matchar ditt urval. <button type="button" onClick={()=>select({})}>Visa alla</button></>:
        'Här visas topplistan när gruppen har simmat sitt första individuella lopp med tävlingsklass i KM eller Sverigetouren.'}
    </div>:<ol className="aq-results" aria-label="Bästa lopp per simmare">
      {rows.map((r,i)=>{
        const event=eventsByKey[r.key]
        return <li key={i} value={r.rank} data-rank={r.rank} data-mine={!!r.mine}>
          <b className="aq-rank" aria-label={'Plats '+r.rank}>{r.rank}</b>
          <div className="aq-name">
            <strong>{r.nickname}{r.mine&&<em>Du</em>}</strong>
            <small>{raceClasses[r.category]}{stageNames[r.stage]&&' · '+stageNames[r.stage]}</small>
          </div>
          <div className="aq-event">
            <b>{eventLabel(event)} · {event.pool} m bassäng</b>
            <small>{r.source} · {r.date}{r.simulated&&' · Simulerat'}</small>
          </div>
          <strong className="aq-time">{kmTime(r.total)}</strong>
          <strong className="aq-points">{r.points}<small>AQUA</small></strong>
        </li>
      })}
    </ol>}
  </section>
}
