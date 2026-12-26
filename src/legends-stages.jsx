import React from 'react'
import { careerRules,stageNames,xpForLevel } from '../shared/legends-levels.js'
import './legends-stages.css'

const number=n=>n.toLocaleString('sv-SE')
const stages=Object.keys(stageNames)
export function StageBadge({id}){
  const n=stages.indexOf(id)+1
  return <svg className="slc-badge" data-tier={id} viewBox="0 0 80 82" aria-hidden="true">
    <path d="M40 2 74 15 71 48Q68 65 40 80Q12 65 9 48L6 15Z" fill="currentColor"/>
    <path d="M40 6 70 18 67 46Q64 62 40 75Q16 62 13 46L10 18Z" fill="#062341"/>
    <path d="M40 9 67 20 64 44Q62 60 40 71Z" fill="currentColor" opacity=".14"/>
    {Array.from({length:n},(_,i)=><path key={i} transform={'translate('+(40+16*(i-(n-1)/2))+' '+(n===3&&i!==1?31:26)+') scale('+(n===1?1.38:.92)+')'}
      fill="currentColor" d="M0 -9 2.6 -3 9 -2.6 4 2 5 9 0 5 -5 9 -4 2 -9 -2.6 -2.6 -3Z"/>)}
    <path d="M19 48q7 5 14 0t14 0t14 0M24 56q5 4 11 0t11 0t10 0" stroke="currentColor" strokeWidth="3.3" strokeLinecap="round" fill="none"/>
  </svg>
}

export function StageTrack({now,levels,children}){
  const rules=careerRules(levels)
  const {stage,xp}=now
  const next=stages[stages.indexOf(stage)+1]
  const start=xpForLevel(rules[stage]||1,levels)
  const goal=next?xpForLevel(rules[next],levels):0
  return <div className="slc-track">
    <div className="slc-podium">{stages.map((id,i)=>{
      const end=rules[stages[i+1]]
      return <div key={id} data-tier={id} data-active={id===stage} aria-current={id===stage?'step':undefined}>
        <StageBadge id={id}/><b>{stageNames[id]}</b>
        <small>Nivå {rules[id]||1}{end?'–'+(end-1):'+'}</small>
        {children?.(id)}
      </div>
    })}</div>
    {next?<><div className="slc-line"><b>{number(goal-xp)} XP till {stageNames[next]}</b><span>{number(xp)} / {number(goal)} XP</span></div>
      <div className="slc-meter"><i style={{width:100*(xp-start)/(goal-start)+'%'}}/></div></>:
      <div className="slc-line"><b>Alla tre klasser upplåsta</b><span>{number(xp)} XP</span></div>}
  </div>
}
