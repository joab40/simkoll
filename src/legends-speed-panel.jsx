import React,{useId,useMemo,useState} from 'react'
import { activeGoal,ambitionTip,bestDrill,forecast,goalTime,plans,speedBreakdown,weeksTo } from '../shared/legends-forecast.js'
import { defaultEnergyRules,weeklySources } from '../shared/legends-energy.js'
import { kmTime } from '../shared/legends-km-engine.js'
import { directions,savedSeconds,specialRules } from '../shared/legends-special.js'
import { playerCategory,strokeName } from '../shared/legends-player.js'
import { benchmarks,CourseFields,courseFor,GoalPicker,targets } from './legends-goal-picker.jsx'
import { usePublished } from './legends-studio-context.js'
import { Illustration } from './legends-illustration.jsx'

const when=week=>week==null?'Saknas':week<0?'Ej inom 52 v':week===0?'Inom räckhåll':'Vecka '+week
const format=n=>n<0?'+'+savedSeconds(-n):n?'−'+savedSeconds(n):'0,00 s'

function Trend({times,goal,week}){
  const id=useId()
  const end=week<0?52:Math.max(16,Math.ceil(week/4)*4)
  const low=Math.min(...times.slice(0,end+1)),high=Math.max(...times.slice(0,end+1))
  const x=i=>i*400/end,y=t=>96-86*(high-t)/Math.max(1,high-low)
  const line=times.slice(0,end+1).map((t,i)=>x(i)+','+y(t)).join(' ')
  return <div className="sf-trend">
    <div><span>Nu <b>{kmTime(times[0])}</b></span><span>Efter {end} v <b>{kmTime(times[end])}</b></span></div>
    <svg viewBox="0 0 400 108" preserveAspectRatio="none" role="img"
      aria-label={'Beräknad tid från '+kmTime(times[0])+' till '+kmTime(times[end])+' efter '+end+' veckor'}>
      <defs><linearGradient id={id} x2="0" y2="1">
        <stop stopColor="#46f5dd" stopOpacity=".4"/><stop offset="1" stopColor="#26bfff" stopOpacity=".04"/>
      </linearGradient></defs>
      {[10,53,96].map(v=><path key={v} d={'M0 '+v+'h400'} stroke="#a8e8fd30" strokeDasharray="4 5"/>)}
      <polygon points={'0,108 '+line+' 400,108'} fill={'url(#'+id+')'}/>
      <polyline points={line} fill="none" stroke="#61f7da" strokeWidth="3" strokeLinejoin="round"/>
      {goal>=low&&goal<=high&&<path d={'M0 '+y(goal)+'h400'} stroke="#ffd362" strokeDasharray="7 4" strokeWidth="2"/>}
      {[0,1,2,3,4].map(i=>i*end/4).map(i=><circle key={i} cx={x(i)} cy={y(times[i])} r="3.5" fill="#07233e" stroke="#61f7da" strokeWidth="2"/>)}
      {week>0&&<circle cx={x(week)} cy={y(times[week])} r="5" fill="#ffdb6c" stroke="#122949" strokeWidth="2"/>}
    </svg>
    <div>{[0,1,2,3,4].map(i=><small key={i}>{i?'v '+end*i/4:'Nu'}</small>)}</div>
  </div>
}

export function Projection({context,stage,demo,goal,studio=false}){
  const {event,pool,model}=context
  const config=usePublished('energy')?.value||defaultEnergyRules
  const changes=usePublished('records')?.value
  const daily=config.daily*7
  const options={daily,active:daily+100,full:daily+100+weeklySources.reduce((n,id)=>n+config[id],0)}
  const [income,choose]=useState(demo?'daily':'active')
  const [plan,pick]=useState('swim')
  const budget=options[income]
  const {times,split}=useMemo(()=>forecast(context,{budget,logged:income!=='daily',plan}),[context,budget,income,plan])
  const lines=benchmarks({...event,pool},playerCategory(model),stage,changes)
  const active=goal?.stroke===event.stroke&&goal.distance===event.distance&&goal.pool===pool
  const selected=active&&goal.record
  const target=active&&(goal.time||lines.find(r=>r.id===selected)?.total)
  const week=weeksTo(times,target,!!selected)
  return <section className="sf-projection">
    <div className="sf-title"><h3>{studio?'Prova en säsong':'Min målprognos'}</h3>
      {active&&<b>{selected?targets[selected]:'Mitt mål'} · {kmTime(target)}</b>}</div>
    <div className="sf-fields">
      <label>Energi per vecka<select value={income} onChange={e=>choose(e.target.value)}>
        <option value="daily">{daily} · Dagsenergi</option>
        <option value="active">{options.active} · Alla pass</option>
        <option value="full">{options.full} · Alla bonusar</option>
      </select></label>
      <label>Träningsplan<select value={plan} onChange={e=>pick(e.target.value)}>
        {Object.entries(plans).map(([id,label])=><option key={id} value={id}>{label}</option>)}
      </select></label>
    </div>
    <small>Vecka 1 · {strokeName(event.stroke)} {split.swim} · Gym {split.gym} · Land {split.land}</small>
    <div aria-live="polite">
      {active&&<div className="sf-target"><span>{target?'Beräknad målfart':'Rekordtid saknas'}</span><b>{when(week)}</b></div>}
      <Trend times={times} goal={target} week={week}/>
      <div className="sf-lines">
        {lines.map(row=><div key={row.id} data-selected={row.id===selected}>
          <span>{row.label}</span><strong>{kmTime(row.total)}</strong>
          <b>{when(weeksTo(times,row.total,true))}</b>
        </div>)}
      </div>
    </div>
    <small>{income==='daily'?'Enbart dagsenergi.':(demo?'Exempel för ett spelarkonto. ':'')+'Alla veckomål i simning, gym och landträning'+(income==='full'?' samt alla veckobonusar.':'.')} Jämn fart med neutral start och vändning. Du behöver simma loppet för att sätta rekord.</small>
  </section>
}

function Breakdown({context}){
  const {base,current,rows,saved}=speedBreakdown(context)
  const max=Math.max(1,...rows.map(row=>Math.abs(row.saved)))
  return <section className="sf-breakdown">
    <div className="sf-title"><h3>Så byggs din fart</h3></div>
    <div className="sf-clock">
      <div><small>Grundtid</small><strong>{kmTime(base)}</strong></div>
      <span aria-hidden="true">→</span>
      <div><small>Beräknad tid</small><strong>{kmTime(current)}</strong></div>
      <b>{format(saved)}</b>
    </div>
    <div className="sf-bars">{rows.map(row=><div key={row.id} data-type={row.id}>
      <span>{row.label}</span><i><i style={{width:Math.abs(row.saved)*100/max+'%'}}/></i><b>{format(row.saved)}</b>
    </div>)}</div>
    <small>Samma avatar och tajming. Vi lägger till en del i taget för att räkna varje hundradel en gång. Äldre bensparkar och upphopp kan vara uppskattade.</small>
  </section>
}

export default function SpeedPanel({progress,player,demo,session,advise,bound,busy}){
  const {model}=player
  const {data:{now:data},now,levels}=progress
  const goal=activeGoal(data,model.favoriteStroke)
  const [choice,choose]=useState(null)
  const [editing,edit]=useState(false)
  const course=bound||choice||courseFor(goal,model)
  const {stroke,distance,pool}=course
  const published=usePublished('special')?.value
  const rules=progress.data.specialPrices||published
  const context=useMemo(()=>({data,model,levels,pool,event:{stroke,distance,relay:false},
    rules:specialRules(rules)}),
    [data,model,levels,pool,stroke,distance,rules,now.strokeCurve])
  const general=!bound&&goal&&!goal.stroke
  const energy=progress.data.balances?.energy
  const tip=general?ambitionTip({model,data,config:context.rules,levels,energy}):null
  const best=!tip&&(bestDrill(context,energy)||bestDrill(context))
  const target=goalTime(goal,model,now.stage,usePublished('records')?.value)
  const attainable=target&&goal.stroke===stroke&&goal.pool===pool&&goal.distance===distance&&
    speedBreakdown(context).current<=target-(goal.record?1:0)
  const advice=tip||(attainable?{screen:'trial',options:{pool,event:context.event},text:'Jag har farten för mitt mål. Ska vi testa i bassängen?',label:'Testa i 3D'}:
    best?{...best,text:best.label+' ger mest fart per energi på '+distance+' m '+strokeName(stroke).toLowerCase()+' just nu. Cirka '+savedSeconds(best.saved)+' på ett pass.',
      label:best.label+' · '+best.energy+' energi'}:
    {screen:'special',options:course,text:'Vi kan finslipa tajmingen. Just nu syns ingen hel hundradel efter ett enda pass.',label:'Till specialträningen'})
  return <section className="sf-panel" aria-label="Fart och mål">
    {!bound&&<div className="sf-title">
      <div><small>Mitt mål i spelet</small><h3>{goal?(targets[goal.record]||directions[goal.kind])+
        (goal.stroke?' · '+goal.distance+' m '+strokeName(goal.stroke).toLowerCase()+' · '+goal.pool+' m bassäng':'')+(goal.time?' · '+kmTime(goal.time):''):'Vad vill du göra?'}</h3></div>
      {!editing&&<button type="button" onClick={()=>edit(true)}>{goal?'Byt mål':'Välj mål'}</button>}
    </div>}
    {editing?<GoalPicker {...{goal,model,session}} stage={now.stage} cancel={()=>edit(false)}
      done={next=>{edit(false);choose(next)}}/>:<>
      {!bound&&<CourseFields course={course} change={choose}/>}
      <div className="sf-advice">
        <Illustration model={model} view="face"/>
        <div><b>{player.nickname}</b><span>{advice.text}</span>
          {best&&!attainable&&energy<best.energy&&<small>Du kan öva gratis tills du har mer energi. Då får du inga Gainz.</small>}
        </div>
        <button type="button" disabled={busy} onClick={()=>advise(advice)}>{advice.label} →</button>
      </div>
      <div className="sf-columns">
        <Breakdown context={context}/>
        <Projection {...{context,demo,goal}} stage={now.stage}/>
      </div>
    </>}
  </section>
}
