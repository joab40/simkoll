import React,{useState} from 'react'
import { coachPlan,focuses } from '../shared/legends-coach-plan.js'
import { gymLoad,gymNumber } from '../shared/legends-gym.js'
import { strokes,specialties } from '../shared/legends-special.js'
import { strokeName } from '../shared/legends-player.js'
import { exercises } from '../shared/legends-training.js'
import { gameXp } from './legends-graphics/development.js'
import './legends-coach-plan.css'

function gymNote(row){
  if(row.unlocked)return 'Ny vikt · '+gymLoad(row.mode,row.unlocked)
  if(!row.nextKg)return 'Alla vikter upplåsta'
  return row.earned?'Mot '+gymLoad(row.mode,row.nextKg)+' · '+row.percent+' %':'Bara Gainz och XP'
}

export default function CoachPlan({center,send,busy,stroke:chosen,favorite,label}){
  const [focus,choose]=useState(chosen?'swim':'mixed')
  const [stroke,pick]=useState(chosen||(strokes.includes(favorite)?favorite:'freestyle'))
  const [limit,set]=useState(Math.min(25,center.energy))
  const [done,finish]=useState(null)
  if(!center.gym?.progression.simulation)return null
  const budget=Math.min(limit,center.energy)
  const input={budget,focus,stroke}
  const plan=done?.plan||coachPlan(center,input)
  const swim=focus==='swim'||focus==='mixed'
  const title=row=>row.part?(label?.(row.part)||specialties[row.part].label):exercises[row.mode].title
  const run=async()=>{
    const result=await send({action:'coach-train',revision:center.revision,...input,quote:plan.quote})
    if(result?.plan){
      const previous=center.levelRewards?.through||1,award=result.center.levelRewards
      const bonus=award?.through>previous?{level:award.through,energy:award.energy-(center.levelRewards?.energy||0),
        coins:award.coins-(center.levelRewards?.coins||0)}:null
      finish({plan:result.plan,bonus})
    }
  }
  return <details className="sim-coach">
    <summary>
      <svg viewBox="0 0 40 40" aria-hidden="true"><path d="M25 5 10 5 6 9v22l4 4h15l4-4v-6M13 14h9M13 20h5M13 26h3M24 12l12 7-12 7z"/></svg>
      <span><small>Swim Legends-tränaren</small><strong>{done?'Passet är klart':'Simulera träning'}</strong></span>
      <b>{done?'+'+plan.gainz+' Gainz':<span className="sim-open">Se förslag</span>}</b>
    </summary>
    <div className="sim-layout">
      {!done&&<div className="sim-options">
        <h3>Vad vill du träna?</h3>
        <div className="sim-buttons" role="group" aria-label="Träningsfokus">{Object.entries(focuses).map(([id,name])=>
          <button type="button" disabled={busy} key={id} aria-pressed={id===focus} onClick={()=>choose(id)}>{name}</button>)}</div>
        {swim&&(chosen?<strong>{strokeName(stroke)}</strong>:<label>Simsätt
          <select value={stroke} disabled={busy} onChange={e=>pick(e.target.value)}>
            {strokes.map(id=><option key={id} value={id}>{strokeName(id)}{favorite===id?' ★':''}</option>)}
          </select></label>)}
        <label>Energi till passet <output>{budget} av {center.energy}</output>
          <input aria-label="Energi till passet" type="range" min="0" max={center.energy} step="1" value={budget} disabled={!center.energy||busy} onChange={e=>set(e.target.valueAsNumber)}/>
        </label>
        <div className="sim-buttons">{[.25,.5,1].map(n=><button type="button" key={n} disabled={busy||!center.energy}
          aria-pressed={budget===Math.floor(n*center.energy)} onClick={()=>set(Math.floor(n*center.energy))}>{n===1?'Allt':100*n+' %'}</button>)}</div>
        <p>Tränaren varierar övningarna och prioriterar det du tränat minst. Energi som inte räcker till en hel övning sparas.</p>
      </div>}
      <div className="sim-schedule" role="status">
        <h3>{done?'Genomfört pass':'Tränarens förslag'}{swim&&' · '+strokeName(stroke)}</h3>
        {plan?.energy?<><div className="sim-meter">{plan.lines.map((line,i)=><i key={i} style={{flex:line.energy}} data-group={line.group}/>)}</div>
          {done?.bonus&&<b className="sim-level">★ Du nådde nivå {done.bonus.level}!
            {done.bonus.coins>0&&' +'+done.bonus.coins+' mynt'}{done.bonus.energy>0&&' +'+done.bonus.energy+' energi'}</b>}
          <div className="sim-list">{plan.lines.map(row=><div key={row.part||row.mode} data-group={row.group}>
            <span>{row.sets>1?row.sets+' × ':''}{title(row)}{row.group==='gym'&&<small>{gymNote(row)}</small>}</span>
            <b>ϟ {row.energy}</b><strong>+{row.gainz} Gainz</strong>
          </div>)}</div>
          <div className="sim-sum"><strong>+{plan.gainz} Gainz · +{gymNumber(gameXp(plan.gainz))} XP</strong>
            <span>{done?center.energy:center.energy-plan.energy} energi kvar{!done?' före nivåbonus':''}</span></div>
          {!!plan.strokeBonus&&<b className="sim-level">★ +{plan.strokeBonus} extra Gainz i {strokeName(stroke).toLowerCase()}</b>}
          {!done&&<p>Du får grundbelöningen utan utrustningsbonus. {plan.lines.some(r=>r.group==='gym')&&'En simulerad gymserie ger '+center.gym.progression.coach+' % av en perfekt serie. Upprepningar samma dag ger mindre. '}PB kräver att du spelar själv.</p>}
        </>:<p>{center.energy?'Öka budgeten för att få plats med en övning.':'Du har ingen energi kvar. Du kan fortfarande öva fritt.'}</p>}
        {done?<button type="button" onClick={()=>{finish(null);set(Math.min(25,center.energy))}}>Planera ett nytt pass</button>:
          <button type="button" className="sc-primary" disabled={busy||!plan?.energy} onClick={run}>{busy?'Sparar…':'Simulera'+(plan?.energy?' · '+plan.energy+' energi →':'')}</button>}
      </div>
    </div>
  </details>
}
