import React from 'react'
import { stages } from '../shared/legends-pacing.js'
import { xpForLevel } from '../shared/legends-levels.js'
import './legends-titles.css'

export default function TitlePath({level,levels}){
  const next=stages.find(([min])=>level<min)
  return <details className="sl-titles">
    <summary>Alla {stages.length} titlar · {next?'Nästa är '+next[1]+' vid nivå '+next[0]:'Du är Legend!'}</summary>
    <ol>
      {stages.map(([min,name],i)=>{
        const until=stages[i+1]?.[0]
        const current=level>=min&&(!until||level<until)
        return <li key={min} aria-current={current?'step':undefined}>
          <span>{min}{until?'–'+(until-1):'+'}</span>
          <b>{name}{current?' · Du':''}</b>
          <span>{xpForLevel(min,levels).toLocaleString('sv-SE')} XP</span>
        </li>
      })}
    </ol>
    <p>XP visar när varje titel börjar. Efter Legend kan du fortsätta gå upp i nivå utan gräns.</p>
  </details>
}
