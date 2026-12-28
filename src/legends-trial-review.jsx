import React,{useLayoutEffect,useMemo,useRef,useState} from 'react'
import { analyseTrial, gapText, hundredths, simulateTap, tapText } from '../shared/legends-trial-analysis.js'
import { kmTime } from '../shared/legends-km-engine.js'
import { drills } from '../shared/legends-academy.js'
import { stationFor } from '../shared/legends-shop.js'
import { trialHeat, trialReplayHeat, trialClip } from './legends-arena/trial.js'
import { raceFromHeat } from './legends-arena/race.js'
import { chaseMoments } from './legends-arena/chase.js'
import { ChaseReport } from './legends-chase.jsx'
import { deferredPanel } from './deferred-panel.jsx'
import './legends-trial-review.css'
import { TrialSplits } from './legends-splits.jsx'

const Replay=deferredPanel(()=>import('./legends-arena.jsx'),'Öppnar reprisen…')
const ChaseReplay=deferredPanel(()=>import('./legends-chase-replay.jsx'),'Öppnar slowmotion…')
const drillTitle=mode=>mode==='turn'?stationFor(mode).title:drills[mode].title
const momentName=(index,pool)=>index?'Vändning vid '+index*pool+' m':'Starten'
const direction=n=>n===0?'Lika med PB':hundredths(n)+' s '+(n<0?'före':'efter')+' PB'
const titleFor=(item,pool)=>item.kind==='finish'?'Målgång':item.kind==='length'?item.label:momentName(item.index,pool)
const all='all'

function PlayIcon(){
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
    <circle cx="12" cy="12" r="10"/><path d="M10 8l6 4-6 4z" fill="currentColor" strokeLinejoin="round"/>
  </svg>
}

function advice({focus,drill},row){
  if(focus){
    const {index,move}=focus
    if(row.simulated)return (index?'Avataren tog vändningen ':'Avataren reagerade ')+tapText(move,index)+
      '. Spela själv för att försöka tajma '+(index?'vändningen':'starten')+' perfekt.'
    if(!index)return move===null?'Du missade startsignalen. Vänta på grönt och tryck direkt när signalen kommer.':
      'Du tryckte '+move+' ms efter signalen. Öva på att reagera direkt när knappen blir grön.'
    if(move===null)return 'Du missade trycket vid väggen. Följ nedräkningen och sikta på ögonblicket då avataren vänder.'
    return 'Du tryckte '+tapText(move,index)+'. '+(move<0?'Vänta lite längre nästa gång.':'Prova att trycka lite tidigare nästa gång.')
  }
  if(drill==='launch')return 'Din avatar reagerade snabbare i PB-loppet. Öva på startsignalen i Startjakten.'
  if(drill==='fifteen')return 'Din avatar reagerade på '+hundredths(row.reactions[0])+' s. Prova att få med dig farten från starten ut i simningen.'
  if(row.moves)return 'Du träffade alla vändningar på bästa möjliga tid. Prova att hålla farten längre i glidet.'
  return 'Prova att hålla farten i glidet efter frånskjutet. Kör sedan ett testlopp för att mäta din tajming.'
}

function Suggestion({analysis,row,pool,train,play,simulating,toggle}){
  const {focus,drill,walls}=analysis
  const gain=focus&&(focus.difference>0?focus.difference:focus.potential)
  const target=focus?{kind:focus.index?'turn':'start',index:focus.index}:analysis.moments[0]
  return <aside className="ta-focus">
    <span className="pb-eyebrow">Ditt nästa steg</span>
    <h3>{focus?momentName(focus.index,pool):drill==='glide'?'Glid efter vändning':'Starten'}</h3>
    <p>{advice(analysis,row)}</p>
    {focus&&<>
      {focus.reference!=null&&<small>Tajming i PB-loppet · {tapText(focus.reference,focus.index)}</small>}
      <div className="ta-what">
        <b>{hundredths(gain)} s att hämta</b>
        <span>{focus.difference>0?'Med samma tajming som i PB-loppet':'Med bästa möjliga tajming i spelet'}</span>
        <button type="button" className="sc-primary" aria-pressed={simulating} onClick={toggle}>
          {simulating?'Visa mitt lopp igen':focus.difference>0?'Prova PB-tajmingen':'Prova en perfekt träff'}
        </button>
      </div>
    </>}
    <div className="ta-links">
      <button type="button" onClick={()=>play(!focus&&drill==='glide'?walls[0]:target)}>
        <PlayIcon/> Se {drill==='turn'||drill==='glide'?'vändningen':'starten'} i 3D
      </button>
      {train&&<button type="button" onClick={()=>train(drill)}>Öva i {drillTitle(drill)} →</button>}
    </div>
    {train&&<small>Öva fritt är förvalt. Du kan gå direkt tillbaka till samma gren.</small>}
  </aside>
}

function detailFor(item,row,showWalls,compare){
  const {kind,index,time,reference}=item
  if(kind==='start'){
    const reaction=hundredths(time)+' s'
    if(compare)return reaction+' / '+hundredths(reference)+' s'
    return showWalls?'':reaction
  }
  if(!compare)return ''
  if(showWalls)return kmTime(time)+' / '+kmTime(reference)
  if(kind==='turn')return tapText(row.moves[index],index)
  return kind==='length'&&!index?'Efter reaktionen':''
}

function Comparison({analysis,row,pb,pool,play,simulatedIndex,person,event}){
  const [tab,select]=useState('splits')
  const wall=tab==='walls'
  const simulatedRow=useRef(null)
  const simulating=simulatedIndex!=null
  const {moments,walls,detailed}=analysis
  const splitsOnly=!pb&&!detailed
  const showWalls=wall||splitsOnly
  const rows=splitsOnly?[moments[0],...walls]:showWalls?walls:moments
  const span=Math.max(1,...rows.map(item=>Math.abs(item.delta)))
  useLayoutEffect(()=>{
    // Keep the affected length visible even on 1500 m races, without
    // scrolling the simulated finish out of the surrounding dialog.
    const target=simulatedRow.current
    if(!target)return
    const list=target.parentElement
    if(target.offsetTop+target.offsetHeight>list.clientHeight){
      list.scrollTop=target.offsetTop-(list.clientHeight-target.offsetHeight)/2
    }
  },[showWalls,simulatedIndex])
  return <div className="ta-comparison">
    <div className="ta-toggle" role="group" aria-label="Visa loppdata">
      <button type="button" aria-pressed={tab==='splits'} onClick={()=>select('splits')}>Splittar</button>
      {(pb||detailed)&&<button type="button" aria-pressed={tab==='moments'} onClick={()=>select('moments')}>Per moment</button>}
      <button type="button" aria-pressed={wall} onClick={()=>select('walls')}>Vid väggen</button>
    </div>
    {tab==='splits'?<TrialSplits {...{event,pool,person,row}} compare={pb}/>:<>
    {pb?<div className="pb-between ta-legend">
      <span>← {showWalls?'Före PB':'Vunnen tid'}</span><span>{showWalls?'Efter PB':'Tappad tid'} →</span>
    </div>:<p>{showWalls?'Dina mellantider':row.simulated?'Avatarens tajming':'Dina tryck'}</p>}
    <div className="ta-rows" key={String(showWalls)+simulating}>{rows.map(item=>{
      const {kind,index,label,delta,time}=item
      const rest=kind==='rest'
      const interactive=!rest&&!simulating
      const Element=interactive?'button':'div'
      const info=detailFor(item,row,showWalls,!!pb)
      const changed=simulating&&(showWalls?index===simulatedIndex+1:
        simulatedIndex===0?kind==='start':index===simulatedIndex)
      return <Element className="ta-row" key={label} data-sign={Math.sign(delta)}
        ref={changed?simulatedRow:null} data-changed={changed}
        {...(interactive&&{type:'button',onClick:()=>play(item)})}>
        <span>{label}{info&&<small>{info}</small>}</span>
        {pb&&<><span className="ta-track" aria-hidden="true"><i style={{width:50*Math.abs(delta)/span+'%'}}/></span>
          <b>{gapText(delta)}</b></>}
        {!pb&&<b>{!showWalls?tapText(row.moves[index],index):kind==='start'?hundredths(time)+' s':kmTime(time)}</b>}
        {interactive?<><PlayIcon/><span className="ta-sr">Se {titleFor(item,pool)} i 3D</span></>:<i/>}
      </Element>
    })}</div>
    <p>{showWalls?pb?'Din tid / PB vid varje vägg. Skillnaden är total från start.':'Tiden från start till varje vägg.':
      detailed&&walls.length>1?'Tajmingen vid väggen påverkar tiden på nästa längd.':
      'Startreaktionen räknas separat från simtiden.'}</p>
    </>}
    {!detailed&&walls.length>1&&<p>KM och äldre testlopp saknar registrerade tryck. Vändningarna ingår då i längdtiderna.</p>}
  </div>
}

function Playback({target,row,pb,event,pool,person,selected,play}){
  const item=selected===all?null:selected
  // Keep the WebGL scene alive across unrelated updates to the menu.
  const clip=useMemo(()=>item&&trialClip(item,row,pb,pool,event),[item,row,pb,pool,event])
  const heat=useMemo(()=>({...(clip?trialHeat:trialReplayHeat)(event,pool,person,row,pb),target}),[event,pool,person,row,pb,target,clip])
  return <>
    <div className="pb-between ta-replay-top">
      <button type="button" onClick={()=>play(null)}>← Loppanalys</button>
      <h3>{clip?clip.label:'Hela loppet'} · 3D</h3>
      {clip&&<button type="button" onClick={()=>play(all)}>Hela loppet</button>}
    </div>
    {clip?.at!=null&&<div className="ta-cues">
      {[[row,'Du'],[pb,'PB']].map(([r,label])=>r&&<span key={label}>
        <b>{label}</b> {r.moves?tapText(r.moves[item.index],item.index):item.index?
          'Väggtid '+kmTime(r.times.slice(0,item.index).reduce((a,b)=>a+b,0)):'Reaktion '+hundredths(r.reactions[0])+' s'}
      </span>)}
    </div>}
    <Replay key={clip?.label??all} heat={heat} clip={clip}/>
  </>
}

export default function TrialReview({target,row,pb,pool,event,person,train}){
  const [selected,select]=useState(null)
  const [simulating,simulate]=useState(false)
  const [against,compare]=useState(!!row.chase)
  const race=useMemo(()=>row.chase&&raceFromHeat(trialHeat(event,pool,person,row,pb)),[event,pool,person,row,pb])
  const moments=useMemo(()=>race&&chaseMoments(race),[race])
  const own=useMemo(()=>row.chase&&!against?{...row,chase:undefined}:row,[row,against])
  const panel=useRef(null),trigger=useRef(null)
  const analysis=analyseTrial(row,pb,pool)
  const preview=simulating?simulateTap(row,analysis.focus):null
  function play(item){
    if(item&&!selected)trigger.current=document.activeElement
    simulate(false)
    select(item)
  }
  useLayoutEffect(()=>{
    if(!trigger.current)return
    if(selected){
      panel.current.scrollIntoView({block:'start'})
      panel.current.querySelector('.ta-replay-top button')?.focus({preventScroll:true})
    }else{
      const target=panel.current.contains(trigger.current)?trigger.current:panel.current
      panel.current.scrollIntoView({block:'nearest'})
      trigger.current=null
      target.focus({preventScroll:true})
      target.scrollIntoView({block:'nearest'})
    }
  },[selected])
  return <section className="ta-panel" ref={panel} tabIndex={-1} aria-label="Loppanalys">
    {selected&&(against&&selected!==all?<><div className="pb-between ta-replay-top">
      <button type="button" onClick={()=>play(null)}>← Loppanalys</button>
      <h3>{selected.label} · Slowmotion</h3>
      <button type="button" onClick={()=>play(all)}>Hela loppet</button>
    </div>
      <ChaseReplay key={selected.anchor} item={selected} {...{race,moments,play}}/>
    </>:<Playback row={own} target={row.chase&&!against?null:target} {...{pb,event,pool,person,selected,play}}/>)}
    <div className="ta-results" hidden={!!selected}>
      <div className="pb-between ta-heading">
        <div><h2>Loppanalys</h2>
          <p>{against?'Rekordjakten · '+row.chase.id+' · '+kmTime(row.chase.total):
            pb?'Mot '+(row.ghost?'PB vid start':'ditt PB')+' · '+kmTime(pb.total)+(pb.meetId?' · Sverigetouren':pb.km?' · KM':' · Testlopp'):'Din tid blir utgångspunkt för nästa lopp.'}</p>
        </div>
        <button type="button" onClick={()=>play(all)}><PlayIcon/> {row.simulated?'Se repris i 3D':'Hela loppet i 3D'}</button>
      </div>
      {row.chase&&<div className="ta-toggle rc-switch" role="group" aria-label="Välj analys">
        <button type="button" aria-pressed={against} onClick={()=>{compare(true);simulate(false)}}>Rekordspöket · {row.chase.id}</button>
        <button type="button" aria-pressed={!against} onClick={()=>compare(false)}>{pb?'Mitt PB':'Min tajming'}</button>
      </div>}
      {against?<ChaseReport {...{race,moments,play}}/>:<div className="ta-body">
        <div>
          {preview&&<div className="ta-simulation" role="status">
            <div><small>Simulerad tid · Sparas inte</small><b>{kmTime(preview.total)}</b></div>
            <div>{pb?direction(preview.total-pb.total):hundredths(row.total-preview.total)+' s snabbare'}
              <button type="button" onClick={()=>simulate(false)}>Visa mitt lopp</button></div>
          </div>}
          <Comparison row={preview||row} analysis={preview?analyseTrial(preview,pb,pool):analysis}
            simulatedIndex={simulating?analysis.focus.index:null} {...{pb,pool,play,event,person}}/>
        </div>
        <Suggestion {...{analysis,row,pool,train,play,simulating}} toggle={()=>{
          simulate(!simulating)
          if(!simulating)panel.current.scrollIntoView({block:'start'})
        }}/>
      </div>}
    </div>
  </section>
}
