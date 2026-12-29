import React,{useState} from 'react'
import coachPortrait from './legends-graphics/coach.webp'
import { coachPlan,focuses } from '../shared/legends-coach-plan.js'
import { coachAdvice } from '../shared/legends-forecast.js'
import { defaultEnergyRules } from '../shared/legends-energy.js'
import { gymLoad,gymNumber } from '../shared/legends-gym.js'
import { activeGoal,directions,savedSeconds,strokes } from '../shared/legends-special.js'
import { strokeName } from '../shared/legends-player.js'
import { kmTime } from '../shared/legends-km-engine.js'
import { exercises } from '../shared/legends-training.js'
import { gameXp } from './legends-graphics/development.js'
import { GoalPicker,targets } from './legends-goal-picker.jsx'
import { EnergyClock } from './legends-speech.jsx'
import { GameTalk,FinishLines } from './legends-dialogue.jsx'
import { usePublished } from './legends-studio-context.js'
import { cue } from './legends-cues.js'
import './legends-coach-plan.css'

const exercise=(row,stroke)=>row.part?cue(stroke,row.part)[0]:exercises[row.mode].title
function gymNote(row){
  if(row.unlocked)return 'Ny vikt · '+gymLoad(row.mode,row.unlocked)
  if(!row.nextKg)return 'Alla vikter upplåsta'
  return row.earned?'Mot '+gymLoad(row.mode,row.nextKg)+' · '+row.percent+' %':'Bara Gainz och XP'
}

function CoachTip({advice,auto,edit,busy,advise,rest}){
  const {goal,stroke,first,ready,target}=advice
  const race=goal?.stroke
  const title=!goal?'Vad vill du satsa på?':race?goal.distance+' m '+strokeName(stroke).toLowerCase():directions[goal.kind]
  const line=!goal?'Välj ett mål så anpassar jag dina pass. Du kan också börja med mitt förslag.':
    goal.kind==='friends'?'Utmana en kompis eller samla laget för en lagkapp. Det kostar ingen energi.':
    goal.kind==='avatar'?'Vi varierar övningarna så att du kan samla XP och utveckla din simmare.':
    !auto?'Du har valt ett eget pass. Ditt mål finns kvar.':
    goal.kind==='all'?'Vi börjar med '+strokeName(stroke).toLowerCase()+'. Det är ett av dina minst tränade simsätt.':
    ready?'Du har farten för ditt mål i prognosen. Ska vi testa i bassängen?':
    first?exercise(first,stroke)+' ger mest fart per energi. Jag räknar med cirka '+savedSeconds(first.saved)+' snabbare på '+goal.distance+' m efter den övningen.':
    rest&&advice.practice.saved?'Jag föreslår '+exercise(advice.practice,stroke).toLowerCase()+'. Det ger mest fart per energi när du kan träna igen.':
    'Vi slipar på tekniken i '+strokeName(stroke).toLowerCase()+' och bygger vidare på det du tränat minst.'
  return <div className="sim-tip">
    <div className="sim-heading">
      <small>{goal?'Ditt mål':'Tränarens tips'}</small>
      <button type="button" disabled={busy} onClick={edit}>{goal?'Byt mål':'Sätt ett mål'} →</button>
    </div>
    <h3>{title}</h3>
    {race&&<strong>{goal.record?targets[goal.record]+' · ':''}{target?kmTime(target):'Tid saknas'} · {goal.pool} m bassäng</strong>}
    <p>{line}</p>
    {goal?.kind==='friends'&&<button type="button" disabled={busy} onClick={()=>advise({screen:'club'})}>Till Klubbrummet →</button>}
    {goal?.kind==='avatar'&&<button type="button" disabled={busy} onClick={()=>advise({screen:'studio'})}>Till Avatarstudion →</button>}
    {auto&&ready&&<button type="button" disabled={busy} onClick={()=>advise({screen:'trial',options:{pool:goal.pool,event:{distance:goal.distance,stroke}}})}>Testa målet i 3D →</button>}
  </div>
}

function RestDay({advice,center,busy,advise}){
  const {practice,stroke}=advice
  const energy=usePublished('energy')?.value||defaultEnergyRules
  const practiceNow=()=>advise(practice.part?{screen:'special',options:{stroke,part:practice.part,free:true}}:
    {screen:'center',options:{mode:practice.mode,free:true,advice:true}})
  return <div className="sim-schedule sim-rest">
    <h3>Fri övning · {center.energy} energi kvar</h3>
    {center.energyUnavailable?<p>Uppdatera träningen för att se din dagsenergi.</p>:<EnergyClock daily={center.energyRules?.daily??energy.daily}/>}
    <p>{practice.part?cue(stroke,practice.part)[1]:exercises[practice.mode].guide||'Träna på att släppa knappen i grönt.'}</p>
    <button type="button" className="sc-primary" disabled={busy} onClick={practiceNow}>Öva {exercise(practice,stroke).toLowerCase()} →</button>
    <small>Du kan öva utan energi. Det ger inga Gainz eller XP.</small>
  </div>
}

function Session({plan,stroke,done,center,busy,run,reset}){
  const swim=plan.lines.some(r=>r.part)
  return <div className="sim-schedule" role="status">
    <h3>{done?'Genomfört pass':'Dagens pass'}{swim&&' · '+strokeName(stroke)}</h3>
    <div className="sim-meter">{plan.lines.map(line=><i key={line.part||line.mode} style={{flex:line.energy}} data-group={line.group}/>)}</div>
    {done?.bonus&&<b className="sim-level">★ Du nådde nivå {done.bonus.level}!
      {done.bonus.coins>0&&' +'+done.bonus.coins+' mynt'}{done.bonus.energy>0&&' +'+done.bonus.energy+' energi'}</b>}
    <div className="sim-list">{plan.lines.map(row=><div key={row.part||row.mode} data-group={row.group}>
      <span>{row.sets>1?row.sets+' × ':''}{exercise(row,stroke)}{row.group==='gym'&&<small>{gymNote(row)}</small>}
        {!!row.lessonBonus&&<small>Teknikminne +{row.lessonBonus.toLocaleString('sv-SE')} Gainz i momentet</small>}</span>
      <b>ϟ {row.energy}</b><strong>+{row.gainz} Gainz</strong>
    </div>)}</div>
    <div className="sim-sum"><strong>+{plan.gainz} Gainz · +{gymNumber(gameXp(plan.gainz))} XP</strong>
      <span>{done?center.energy:center.energy-plan.energy} energi kvar{!done?' före nivåbonus':''}</span></div>
    {!!plan.strokeBonus&&<b className="sim-level">★ +{plan.strokeBonus} extra Gainz i {strokeName(stroke).toLowerCase()}</b>}
    {done?<button type="button" onClick={reset}>Planera ett nytt pass</button>:<>
      <button type="button" className="sc-primary" disabled={busy} onClick={run}>{busy?'Sparar…':'Kör passet · '+plan.energy+' energi →'}</button>
      <small>Jag kör passet åt dig utan utrustningsbonus. {plan.lines.some(r=>r.group==='gym')&&'Gymserier ger '+center.gym.progression.coach+' % av en perfekt serie. Upprepningar samma dag ger mindre. '}PB kräver att du spelar själv.</small>
    </>}
  </div>
}

export default function CoachPlan({center,send,busy,stroke:chosen,player,progress,advise,initialOpen}){
  const [manual,choose]=useState(null)
  const [custom,pick]=useState(null)
  const [limit,set]=useState(null)
  const [done,finish]=useState(null)
  const [editing,edit]=useState(false)
  const [open,expand]=useState(!!initialOpen)
  const [talk,setTalk]=useState(false)
  const dialogue=usePublished('dialogue')?.value
  const records=usePublished('records')?.value
  if(!center.gym?.progression.simulation)return null
  const budget=Math.min(limit??25,center.energy)
  const goal=activeGoal(center,center.favoriteStroke)
  const advice=open&&!done&&!editing&&coachAdvice({center,model:player.model,progress,records,budget,chosen})
  const stroke=done?.stroke||(manual&&custom)||advice?.stroke
  const focus=manual||advice?.focus
  const input={budget,focus,stroke,lead:manual?undefined:advice?.lead}
  const plan=done?.plan||(advice&&coachPlan(center,input))
  const rest=advice&&!plan?.energy&&!coachPlan(center,{focus:'mixed',stroke,budget:center.energy})?.energy
  const reset=()=>{finish(null);set(null);choose(null);pick(null);edit(false)}
  const run=async()=>{
    const result=await send({action:'coach-train',revision:center.revision,...input,quote:plan.quote})
    if(result?.plan){
      const previous=center.levelRewards?.through||1,award=result.center.levelRewards
      const bonus=award?.through>previous?{level:award.through,energy:award.energy-(center.levelRewards?.energy||0),
        coins:award.coins-(center.levelRewards?.coins||0)}:null
      finish({plan:result.plan,bonus,stroke})
    }
  }
  return <details className="sim-coach" open={open} onToggle={e=>expand(e.currentTarget.open)}>
    <summary>
      <img className="sim-portrait" src={coachPortrait} alt="" width="68" height="68" decoding="async"/>
      <span><small>Swim Legends</small><strong>{done?'Passet är klart':'Min tränare'}</strong></span>
      <b>{done?'+'+plan.gainz+' Gainz':<span className="sim-open">{!goal?'Välj mål':center.energy?'Se mitt pass':'Se dagens tips'}</span>}</b>
    </summary>
    {editing?<div className="sim-editor"><h3>Vad vill du göra i spelet?</h3>
      <GoalPicker model={player.model} goal={goal} stage={progress?.now?.stage} saveGoal={request=>send({...request,revision:center.revision})}
        done={reset} cancel={()=>edit(false)}/>
    </div>:open&&<div className="sim-layout">
      {advice&&<div className="sim-options">
        <CoachTip {...{advice,busy,advise,rest}} auto={!manual} edit={()=>edit(true)}/>
        {dialogue?.enabled!==false&&!manual&&<>
          <button type="button" className="sl-open-talk" aria-expanded={talk} onClick={()=>setTalk(!talk)}>
            {talk?'Stäng samtalet':'Snacka med tränaren och avataren'}</button>
          {talk&&<GameTalk key={[stroke,goal?.kind,advice.lead].join('/')} player={player} energy={center.energy}
            dialogue={dialogue} hint={{...(advice.first||advice.practice),stroke,kind:goal?.kind,distance:goal?.distance,pool:goal?.pool}}
            disabled={busy} choose={advise}/>}
        </>}
        {!rest&&<>
          <label>Energi till passet <output>{budget} av {center.energy}</output>
            <input aria-label="Energi till passet" type="range" min="0" max={center.energy} step="1" value={budget} disabled={busy} onChange={e=>set(e.target.valueAsNumber)}/>
          </label>
          <div className="sim-buttons">{[.25,.5,1].map(n=><button type="button" key={n} disabled={busy}
            aria-pressed={budget===Math.floor(n*center.energy)} onClick={()=>set(Math.floor(n*center.energy))}>{n===1?'Allt':100*n+' %'}</button>)}</div>
          <button type="button" className="sim-custom" disabled={busy} aria-expanded={!!manual}
            onClick={()=>{choose(manual?null:chosen?'swim':'mixed');pick(chosen||advice.stroke)}}>{manual?'↶ Till tränarens förslag':'Välj fokus själv'}</button>
          {manual&&<>
            <div className="sim-buttons" role="group" aria-label="Träningsfokus">{Object.entries(focuses).map(([id,name])=>
              <button type="button" disabled={busy} key={id} aria-pressed={id===focus} onClick={()=>choose(id)}>{name}</button>)}</div>
            {['swim','mixed'].includes(focus)&&<label>Simsätt
              <select value={stroke} disabled={busy} onChange={e=>pick(e.target.value)}>
                {strokes.map(id=><option key={id} value={id}>{strokeName(id)}{center.favoriteStroke===id?' ★':''}</option>)}
              </select></label>}
          </>}
        </>}
      </div>}
      {done&&<FinishLines player={player} scene={done.bonus?'level':'trained'}/>}
      {rest?<RestDay {...{advice,center,busy,advise}}/>:plan?.energy?<Session {...{plan,stroke,done,center,busy,run,reset}}/>:
        <div className="sim-schedule" role="status"><h3>Välj ett pass</h3><p>Öka energin eller byt fokus för att få plats med en hel övning. Oanvänd energi sparas.</p></div>}
    </div>}
  </details>
}
