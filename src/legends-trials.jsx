import { TrialSplits } from './legends-splits.jsx'
import React,{useEffect,useLayoutEffect,useMemo,useRef,useState} from 'react'
import { usePublished } from './legends-studio-context.js'
import { FinishLines } from './legends-dialogue.jsx'
import { strategies } from '../shared/legends-pacing.js'
import { eventLabel, kmTime } from '../shared/legends-km-engine.js'
import { playerCategory, strokeName, wearOutfit } from '../shared/legends-player.js'
import { techSuit, raceSuitStatus, recordSuitRace } from '../shared/legends-tech-suits.js'
import { defaultTour, planTour, setTourGoal, tourDay, tourView } from '../shared/legends-tour-season.js'
import { StageTrack } from './legends-stages.jsx'
import { RaceRewards } from './legends-race-rewards.jsx'
import { confirmRace, raceRates, raceWeek, seniorLimit, settleRace } from '../shared/legends-competition.js'
import { levels,recordLevels } from '../shared/legends-record-book.js'
import { chaseTarget } from '../shared/legends-chase.js'
import { ChasePicker } from './legends-chase.jsx'
import { lookupRecord } from './legends-arena/records.js'
import { meetById } from '../shared/legends-tour.js'
import { favoriteRate,recordClass,specialRules,strokeReceipt,strokes,trainStroke,trainingPrice } from '../shared/legends-special.js'
import { defaultEnergyRules } from '../shared/legends-energy.js'
import { demoEnergy, demoLevels, demoTraining, storeDemoTraining, demoPoints, demoWeek } from './legends-demo.js'
import { gameXp } from './legends-graphics/development.js'
import { trainingView } from '../shared/legends-training.js'
import { attachTrialTechniques, beginTrial, finishTrial, recordsFor, stageRecords, tapEffect, trialEvents, trialKey, withSwim } from '../shared/legends-trials.js'
import { deferredPanel } from './deferred-panel.jsx'
import { Illustration } from './legends-illustration.jsx'
import Finish from './legends-finish.jsx'
import { DuelPicker,DuelResult,Matchup,useDuelOpponents } from './legends-duels.jsx'
import ChallengeBoard,{ ChallengeButton } from './legends-challenges.jsx'
import TrialReview from './legends-trial-review.jsx'
import './legends-trials.css'
const RecordBook=deferredPanel(()=>import('./legends-record-book.jsx'),'Öppnar Rekordboken…')
const RelayChallenge=deferredPanel(()=>import('./legends-record-relay.jsx'),'Öppnar lagkappen…')
import PracticeResults from './legends-practice.jsx'

const Tour=deferredPanel(()=>import('./legends-tour.jsx'),'Hämtar tävlingar…')
const Arena=deferredPanel(()=>import('./legends-trial-arena.jsx'),'Laddar 3D-arenan…')
const difference=n=>(Math.abs(n)/100).toFixed(2).replace('.',',')
const when=date=>new Date(date+'T12:00:00').toLocaleDateString('sv-SE',{day:'numeric',month:'short',year:'numeric'})
const raceName=row=>(meetById(row.meetId)?.name||(row.km?'KM':row.chase?'Rekordjakten · '+row.chase.id:'Testlopp'))+(row.simulated?' · Simulerat':'')
const source=row=>raceName(row)+' · '+when(row.date)
const seconds=row=>row?kmTime(row.total):'–'
const pbLabel=(row,best)=>row.total===best.total?'★ PB':'+'+difference(row.total-best.total)

function localTrials(key,store,player,progress,techniques,onProgress,today,config,memory,rules,energyRules,changes,levels){
  const walletKey=key&&key+'-training'
  function wallet(){
    const saved=demoTraining(walletKey,memory)
    const value=demoEnergy(saved.state,energyRules,levels,saved.revision)
    return {value,revision:saved.revision,view:trainingView(value,demoWeek,demoPoints,saved.revision)}
  }
  if(!store.current){
    try{store.current=key&&JSON.parse(localStorage.getItem(key+'-records'))}catch{ /* Local session. */ }
    store.current??={tests:{}}
  }
  return body=>{
    const state=store.current
    const book={tests:state.tests,km:state.tourBook||{},ledger:state.ledger||{}}
    if(body.action==='trial-open')return {book:{...book,tech:raceSuitStatus(wearOutfit(player.model,1),wallet().value)},tour:tourView(state,today,config)}
    if(body.action==='trial-plan'||body.action==='trial-goal'){
      const next=body.action==='trial-plan'?planTour(state,body,today,config):setTourGoal(state,body)
      store.current=next
      let temporary=!key
      try{if(key)localStorage.setItem(key+'-records',JSON.stringify(next))}catch{temporary=true}
      return {tour:tourView(next,today,config),temporary}
    }
    if(body.action==='trial-start'){
      const active=beginTrial(body,player.model,progress,{...book,wallet:wallet().value,lookupRecord,changes,duel:!!body.opponentId,socialStarts:wallet().value.socialStarts,plans:state.plans,tourLog:body.meetId?tourView(state,today,config).log:undefined,tour:{today,config}},crypto.randomUUID(),Date.now())
      if(active.tour)confirmRace(active,lookupRecord,changes)
      if(active.tour||active.duel)active.rates=raceRates(player.model.favoriteStroke,rules)
      if(body.price&&!active.duel&&!active.tour&&strokes.includes(active.event.stroke))active.price=trainingPrice(rules,'trial',body.price,wallet().view.energy,player.model.favoriteStroke,active.event.stroke)
      if(techniques)active.techniques=techniques
      const previous=recordsFor(book,active.key).best
      if(previous?.techniques)active.ghost.techniques=previous.techniques
      store.current={...state,active}
      if(body.challengeId)active.challengeId=body.challengeId
      return {active,km:book.km,build:progress.build,growth:progress.growth}
    }
    const next=finishTrial(state,body,Date.now(),today,wallet().value.socialStarts)
    if(state.active.techniques)next.last.result.techniques=state.active.techniques
    if(state.active.ghost?.techniques)next.last.result.ghost.techniques=state.active.ghost.techniques
    store.current=next
    let temporary=!key
    const award=next.last.result.award||next.last.result.duel
    if(award||state.active.price||state.active.tech){
      const {view,value,revision}=wallet()
      const {price,event}=state.active
      let trained
      if(award)trained=settleRace(value,view,award,state.active.pool,state.active.rates,next.last.result)
      else if(price&&view.energy>=price.energy&&next.last.result.moves.some(n=>n!==null)){
        trained=trainStroke(value,view,price,event.stroke,'trial')
        next.last.result.training=strokeReceipt(value,event.stroke,price)
      }else if(price)next.last.result.training={skipped:true}
      if(state.active.tech)trained=recordSuitRace(trained??value,state.active,next.last.result)
      if(trained&&trained!==value){
        trained=demoLevels(trained,levels,revision)
        if(!storeDemoTraining(walletKey,memory,{state:trained,revision:revision+1}))temporary=true
        onProgress?.({center:trainingView(trained,demoWeek,demoPoints,revision+1)})
      }
    }
    try{if(key)localStorage.setItem(key+'-records',JSON.stringify(next))}catch{temporary=true}
    return {result:next.last.result,tests:next.tests,ledger:next.ledger,tour:tourView(next,today,config),temporary}
  }
}

// Show the actual finishes, not a smoothed curve. Faster swims approach
// the gold line even when the record predates the last eight attempts.
function Trend({recent,best,row}){
  if(recent.length<2)return null
  const span=Math.max(100,...recent.map(r=>r.total-best.total))
  const points=[...recent].reverse().map((r,i)=>({
    x:3+i*94/(recent.length-1),y:10+80*(r.total-best.total)/span,r,
  }))
  const line=points.map(({x,y})=>x+','+y).join(' ')
  return <div className="pb-trend" aria-hidden="true">
    <div className="pb-between"><b>★ {seconds(best)}</b><span>Mot personbästa</span></div>
    <div className="pb-chart">
      <svg viewBox="0 0 100 100" preserveAspectRatio="none">
        <polygon points={'3,100 '+line+' 97,100'} fill="#39dff51a"/>
        <polyline points={line} fill="none" stroke="currentColor" strokeWidth="2.5" vectorEffect="non-scaling-stroke"/>
      </svg>
      {points.map(({x,y,r},i)=><i key={i} style={{left:x+'%',top:y+'%'}}
        data-best={r.total===best.total} data-selected={r===row}/>)}
    </div>
    <div className="pb-between"><span>{seconds(points[0].r)}</span><span>Senast · {seconds(recent[0])}</span></div>
  </div>
}

const sameTime=(a,b)=>a&&b&&a.id===b.id&&a.total===b.total&&a.date===b.date&&a.km===b.km&&
  a.reactions[0]===b.reactions[0]&&a.times.every((time,i)=>time===b.times[i])

function ClassBests({book,code,progress,changes,model}){
  const bests=stageRecords(book,code)
  const {now,levels}=progress
  const best=recordsFor(book,code).best
  const sr=lookupRecord(code,playerCategory(model),'SR',changes)
  const limit=seniorLimit(sr?.total,now.career.qualify)
  const medals=Object.values(book.ledger||{}).flat().filter(row=>row.place<=3)
  return <>
    <div className="pb-between"><h3>Mina klassbästan</h3><span>Genom hela karriären</span></div>
    <StageTrack now={now} levels={levels}>{id=>{
      const row=bests[id]
      const count=medals.filter(r=>r.stage===id).length
      return <><strong>{kmTime(row?.total)}</strong>
        <small>{row?row.date:'Ingen tid'}</small>
        {row?.simulated&&<small>Simulerat</small>}
        {count>0&&<small>★ {count} {count===1?'tourmedalj':'tourmedaljer'}</small>}</>
    }}</StageTrack>
    {now.stage==='junior'&&limit&&<div className="slc-qualification">
      <b>{best?.total<=limit?'✓ Kvalad för seniorernas rekordjakt':'Seniorkval · '+kmTime(limit)}</b>
      {' · '}Simma på {kmTime(limit)} eller snabbare så kan du utmana båda klubbrekorden på nästa tävlingsstart i grenen. Du behåller din juniorplats.
    </div>}
    {best&&!best.stage&&<small>Ditt tidigare PB gäller fortsatt. Klassbästan räknas från ditt första lopp med sparad klass.</small>}
  </>
}

function Times({record,pool,person,event,inspect,picked,pick}){
  const {best,meet,test,recent}=record
  const detail=useRef(null)
  const row=picked||recent.find(r=>sameTime(r,best))||best
  if(!best)return <div className="pb-empty"><b>Här börjar din rekordresa</b>
    <p>Kör ett testlopp, åk på en tävling eller simma grenen i ett KM. Nästa gång kan du tävla mot din egen tid.</p></div>
  return <div className="pb-columns">
    <div>
      <div className="pb-best">
        <span className="pb-eyebrow">★ Personbästa</span>
        <strong>{seconds(best)}</strong><span>{source(best)}</span>
      </div>
      <div className="pb-pair">{[['Test-PB',test],['Tävlings-PB',meet]].map(([label,item])=>
        <button type="button" key={label} disabled={!item} aria-pressed={!!sameTime(item,row)}
          onClick={()=>pick(recent.find(r=>sameTime(r,item))||item)}>
          <span>{label}</span><b>{seconds(item)}</b>
        </button>)}</div>
      <div className="pb-selected" ref={detail} aria-live="polite">{source(row)} · {seconds(row)}</div>
      <button type="button" className="pb-inspect" onClick={()=>inspect(row)}>Loppanalys & repris i 3D →</button>
      <TrialSplits {...{event,person}} key={recent.indexOf(row)} row={row} compare={row.total!==best.total?best:null} pool={pool}/>
    </div>
    <div className="pb-history">
      <Trend recent={recent} best={best} row={row}/>
      <div className="pb-between"><h3>Senaste lopp</h3><span>Mot PB</span></div>
      {recent.map((item,i)=><button type="button" key={i} aria-pressed={row===item} onClick={()=>{
        pick(item)
        if(detail.current.getBoundingClientRect().top<80)detail.current.scrollIntoView({block:'start'})
      }}>
        <span>{raceName(item)}<small>{when(item.date)}</small></span>
        <strong>{seconds(item)}</strong><b data-pb={item.total===best.total}>{pbLabel(item,best)}</b>
      </button>)}
      <p>Välj ett lopp för att se tiderna per längd.</p>
    </div>
  </div>
}

function Standings({rivals,person,result}){
  const swimmers=[{nickname:person.nickname,total:result.total,me:true},...rivals].sort((a,b)=>a.total-b.total)
  return <div className="pb-standings pb-splits">
    <table aria-label="Resultat i finalen">
      <thead><tr><th>Plats</th><th>Simmare</th><th>Tid</th><th>Efter</th></tr></thead>
      <tbody>{swimmers.map(({nickname,total,me},i)=>{
        const behind=total-swimmers[0].total
        return <tr key={i} data-me={!!me}>
          <th>{swimmers.findIndex(r=>r.total===total)+1}.</th>
          <td>{nickname}{me?' (du)':''}</td><td>{kmTime(total)}</td>
          <td>{behind?'+'+difference(behind):'–'}</td>
        </tr>
      })}</tbody>
    </table>
  </div>
}

function SimulatedTiming({result}){
  const {moves,reactions}=result
  const turns=moves.length-1
  const potential=moves.reduce((sum,n,i)=>sum+tapEffect(n,i)-tapEffect(0,i),0)
  return <div className="pb-auto-timing">
    <span className="pb-eyebrow">Avatarens lopp</span>
    <b>Start {difference(reactions[0])} s{turns>0&&(' · '+turns+(turns===1?' vändning':' vändningar'))}</b>
    <p>Med perfekt tajming kan du ta in <b>{difference(potential)} s</b>.</p>
  </div>
}

function Score({children,cabinet,special,goal,target,result,previous,person,temporary,pool,event,retry,records,train,history,tour,rivals,opponent,invited}){
  const [replay,show]=useState(false)
  const delta=previous?result.total-previous.total:0
  const record=!previous||delta<0
  return <>
    {!history&&<Finish {...{result,previous,person,event,pool}} duelWin={opponent&&result.total<opponent.total}/>}
    {opponent&&<DuelResult {...{opponent,person,event,pool,result,retry,replay,show,invited}}/>}
    {children}
    <div className="pb-finish" data-record={record&&!history}>
      <div>
      {result.simulated&&!history&&<SimulatedTiming result={result}/>}
      {!history&&!temporary&&<FinishLines player={person} scene={record?'pb':'finish'}/>}
      {result.tech&&<div className="pb-award">
        <b>{techSuit(result.tech.id)?.name} · {result.tech.compression} % kompression vid start</b>
        <span>{result.tech.left?result.tech.left+' lopp kvar efter målgång':'Dräkten är utsliten. Du kan köpa en ny i Simbutiken.'}</span>
      </div>}
      {history&&<><span className="pb-eyebrow">{eventLabel(event)} · {pool} m bassäng</span>
      <h2>{history?source(result):!previous?'Ditt första PB!':delta<0?'Nytt personbästa!':delta===0?'Tangerat PB!':'I mål!'}</h2>
      <strong>{seconds(result)}</strong>
      <p>{!previous?'Nu har du en tid att utmana.':delta===0?'Tangerat PB':
        difference(delta)+' s '+(delta<0?'före':'efter')+(result.ghost?' PB vid start':' ditt PB')+' · '+seconds(previous)}</p></>}
      {target&&<div className="pb-award" style={{color:target.color}}>
        <b>{target.label} · {target.id==='SPEL'||target.id==='PB'?'Spelet':target.category} · {kmTime(target.total)}</b>
        <span>{result.total===target.total?'Precis på rekordtiden!':difference(result.total-target.total)+' s '+(result.total<target.total?'före':'efter')+(result.chase?' rekordspöket':' rekordlinjen')}</span>
      </div>}
      {goal&&<div className="pb-award"><b>{result.total<=goal.time?'★ Du klarade målet!':difference(result.total-goal.time)+' s till målet'} · {kmTime(goal.time)}</b></div>}
      {result.training&&!history&&<div className="pb-award"><b>{result.training.skipped?'Fri övning · Ingen energi drogs':
        strokeName(event.stroke)+' · +'+result.training.gainz+' Gainz · +'+gameXp(result.training.gainz).toLocaleString('sv-SE')+' XP'}</b></div>}
      {!!(result.training?.strokeBonus||result.strokeBonus)&&<div className="pb-award"><b>★ +{result.training?.strokeBonus||result.strokeBonus} extra Gainz i simsättet</b></div>}
      {result.training?.lesson&&<div className="pb-award"><b>Teknikminne +{result.training.lesson.extra.toLocaleString('sv-SE')} Gainz i tajming</b></div>}
      {result.award?.energy===undefined&&result.award&&<div className="pb-award">
        <b>{raceName(result)} · Plats {result.award.place} av 4</b>
        <span>+{result.award.gainz} Gainz · +{gameXp(result.award.gainz)} XP · {{launch:'Starter',turn:'Vändningar',distance:'Distans'}[result.award.mode]}
          {result.award.coins>0&&' · +'+result.award.coins+' mynt'}</span>
        {result.award.place<=3&&<b>★ {['Guld','Silver','Brons'][result.award.place-1]} i ditt prisskåp!</b>}
        {result.award.capped&&<small>Veckotaket för prismynt är nått. Alla dina poäng räknas.</small>}
      </div>}
      {history&&result.duel&&<b>Kompisduell · +{result.duel.gainz} Gainz · +{result.duel.xp} XP</b>}
      {history&&result.award?.xp!==undefined&&<b>+{result.award.gainz} Gainz · +{result.award.xp} XP · +{result.award.coins} mynt</b>}
      {temporary&&<small>Resultatet finns kvar medan spelet är öppet.</small>}
      </div>
      {result.efforts&&event.distance>=100&&<div className="pb-strategy">
        <b>{strategies[result.efforts[0].plan].label} · Trötthet i mål {result.efforts[0].load} %</b>
        <span>Första {pool} m {kmTime(result.times[0])} · Sista {pool} m {kmTime(result.times.at(-1))}</span>
        <small>Tröttheten gäller bara det här loppet. Din spelenergi är ett separat saldo.</small>
      </div>}
      {rivals&&<Standings {...{rivals,person,result}}/>}
      <div className="pb-actions">
        {!opponent&&<button type="button" onClick={retry}>{tour?'Till tävlingen':result.chase?'Tillbaka':target?'Rekordboken':'Nytt testlopp'}</button>}
        {special&&!tour&&strokes.includes(event.stroke)&&<button type="button" onClick={()=>special(event.stroke)}>Träna {strokeName(event.stroke).toLowerCase()} →</button>}
        {tour&&!history&&<button type="button" onClick={cabinet}>★ Prisskåpet</button>}
        <button type="button" onClick={records}>{history?'← Mina PB':'★ Mina PB'}</button>
      </div>
    </div>
    {!replay&&<TrialReview target={target} row={result} pb={previous} {...{person,pool,event,train}}/>}
    {replay&&<details className="pb-splits"><summary>Alla mellantider</summary>
      <TrialSplits row={result} compare={previous} {...{event,pool,person}}/>
    </details>}
  </>
}

export default function Trials({homeLabel='Simhallen',box,duelTarget,club,special,initial,initialMeet,panel,demoDay,reportRace,onSuitWear,onProgress,pool:initialPool,initialEvent,initialOpponent,initialInvitation,train,initialPractice,trainPractice,demoMemory,player,progress,save,demoKey,demoRecords,onRevoked,guard,back}){
  const [tab,go]=useState(initialPractice?.gym?'gym':initialPractice?'practice':panel==='book'?'book':['duel','challenges'].includes(panel)?'challenges':initial)
  const [invitation,setInvitation]=useState(initialInvitation??null)
  const [focusDuel,focus]=useState(typeof duelTarget==='string'?duelTarget:null)
  const [pool,changePool]=useState(initialPool)
  const [stroke,choose]=useState(initialEvent?.stroke||player.model.favoriteStroke||'freestyle')
  const [distance,meters]=useState(initialEvent?.distance??(stroke==='medley'?initialPool*4:50))
  const [picked,pick]=useState(null)
  const [history,inspect]=useState(null)
  const [cabinet,showCabinet]=useState(0)
  const [book,setBook]=useState(null)
  const [serverWeek,setWeek]=useState(null)
  const [round,change]=useState(null)
  const [error,fail]=useState(null)
  const [busy,wait]=useState(false)
  const revision=useRef(null),lock=useRef(false),root=useRef(null)
  const live=!!round&&!round.result
  useEffect(()=>{
    if(live)reportRace?.(true)
    return ()=>{if(live)reportRace?.(false)}
  },[live,reportRace])
  const model=useMemo(()=>wearOutfit(player.model,1),[player.model])
  const exhausted=progress.data?.balances?.energy===0
  const person=useMemo(()=>({nickname:player.nickname,model,exhausted,build:progress.display?.build,growth:progress.display?.growth}),
    [player.nickname,model,progress.display,exhausted])
  const events=useMemo(()=>trialEvents(pool),[pool])
  const event=events.find(e=>e.stroke===stroke&&e.distance===distance)
  const key=trialKey(pool,event)
  const record=book&&recordsFor(book,key)
  const [mode,setMode]=useState(panel==='duel'||initialOpponent||initialInvitation?'friend':'pb')
  const challenge=mode==='friend'&&tab==='trial'
  const hunting=mode==='chase'&&tab==='trial'
  const duel=useDuelOpponents(challenge&&!invitation&&!round&&!!book,save,player,event,pool,initialOpponent)
  const rival=invitation?.person||duel.opponent
  const [selection,select]=useState({code:key,...recordClass(playerCategory(player.model),progress.now?.stage)})
  const rules=specialRules(usePublished('special')?.value)
  const practiceRate=favoriteRate(player.model.favoriteStroke,stroke,rules)
  const energyRules=usePublished('energy')?.value||defaultEnergyRules
  const [paid,setPaid]=useState(false)
  const [strategy,setStrategy]=useState('even')
  const energy=progress.data?.balances?.energy??0
  const canTrain=strokes.includes(stroke)&&energy>=rules.trial.energy
  const goal=progress.data?.now?.strokeGoals?.[stroke]
  const targetGoal=goal?.pool===pool&&goal.distance===distance?goal:null
  const [relay,setRelay]=useState(null)
  const target=useRef(null)
  const techniques=usePublished('technique')?.value
  const config=usePublished('tour')?.value||defaultTour
  const [tour,setTour]=useState(null)
  const changes=usePublished('records')?.value
  const targets=hunting?levels.map(id=>lookupRecord(key,selection.category,id,changes)||{id,...recordLevels[id]}):[]
  const selected=targets.find(r=>r.id===selection.level&&r.total)??targets.find(r=>r.total)
  const local=save?null:localTrials(demoKey,demoRecords,player,progress.now,techniques,onProgress,demoDay||tourDay(),config,demoMemory,rules,energyRules,changes,progress.levels)
  const latestWeek=progress.data?.raceWeek
  const confirmed=serverWeek&&(!latestWeek||serverWeek.monday>=latestWeek.monday)?serverWeek:latestWeek
  const week=save?confirmed||raceWeek(book?.ledger,tour?.today||tourDay(),config):
    raceWeek(book?.ledger,demoDay||tourDay(),config,demoTraining(demoKey&&demoKey+'-training',demoMemory).state.socialStarts)
  const ask=async body=>{
    if(lock.current)return
    lock.current=true;wait(true);fail(null)
    try{
      const next=await (save||local)({...body,...(initial==='tour'&&body.action==='trial-open'&&{tour:true}),
        ...(body.action==='trial-open'&&techSuit(model.design?.print)&&{suit:true}),revision:revision.current})
      // A broken or empty HTTP 200 must leave the original attempt available
      // for retry, especially if the server already committed the finish.
      if(save&&(!Number.isSafeInteger(next?.revision)||
        (body.action==='trial-open'&&(!next.book?.tests||!next.book.km))||
        (body.action==='trial-start'&&(!next.active?.base?.times?.length||!next.km||(body.chase&&!next.active.chase)||
          (body.opponentId&&(!next.opponent?.score||next.opponent.id!==body.opponentId))))||
        (body.action==='trial-finish'&&(next.result?.id!==body.id||!next.tests)))){
        throw new Error('Kunde inte bekräfta svaret från simhallen.')
      }
      if(initial==='tour'&&['trial-open','trial-plan','trial-goal'].includes(body.action)&&!next.tour?.config)throw new Error('Kunde inte läsa kalendern.')
      attachTrialTechniques(next)
      if(next.raceWeek)setWeek(next.raceWeek)
      if(next.tour)setTour({...next.tour,temporary:next.temporary})
      revision.current=next.revision
      if(next.book){setBook(next.book);change(null);pick(null)}
      if(next.active){
        setBook({...book,km:next.km})
        change({active:next.active,opponent:body.opponentId?(save?next.opponent:rival):null,
          target:next.active.chase?chaseTarget(next.active.chase):target.current?.code===next.active.key?target.current:null,
          person:{nickname:player.nickname,model,exhausted,
          ...(progress.show&&{growth:next.growth,build:next.build})}})
      }
      if(next.result){
        if(save&&next.result.tech&&!next.center)onSuitWear?.(next.result.tech)
        if(round.active.challengeId)box.finish(round.active.challengeId,next.result.total)
        if(next.result.training||next.result.award||next.result.duel){
          setPaid(false)
          if(next.center)onProgress?.({...next,center:{...next.center,raceWeek:next.raceWeek}})
          else if(save)progress.refresh()
        }
        setBook({...book,tech:next.result.tech,tests:next.tests,ledger:next.ledger||book.ledger,
          km:next.result.meetId?withSwim(book.km,round.active.key,next.result):book.km})
        pick(null)
        change(prev=>({...prev,result:next.result,temporary:next.temporary}))
      }
    }catch(e){
      if(body.challengeId&&e.status===409){showChallenges();box.load()}
      else if(body.opponentId&&e.status===409)duel.refresh()
      if(e.status===409&&save)progress.refresh()
      if(e.status===403)onRevoked?.()
      fail({message:e.message||'Kunde inte nå simhallen.',retry:e.status===409||body.opponentId?{action:'trial-open'}:body})
    }finally{lock.current=false;wait(false)}
  }
  useEffect(()=>{if(tab!=='practice'&&tab!=='gym'&&!book)ask({action:'trial-open'})},[tab])
  useLayoutEffect(()=>{
    guard.current=()=>!lock.current&&(!live||window.confirm('Avbryt loppet? Ingen tid sparas.'))
    const section=root.current
    const dialog=section.closest('dialog')
    if(dialog)dialog.scrollTop=0
    else if(section.getBoundingClientRect().top<0)section.scrollIntoView({block:'start'})
    return ()=>{guard.current=null}
  },[guard,!!live,!!round?.result,!!history,!!relay,tab])
  function chooseEvent(next){
    pick(null)
    if(next.stroke!==stroke||next.distance!==distance)duel.choose(null)
    choose(next.stroke);meters(next.distance)
  }
  function showChallenges(id){
    setInvitation(null);focus(id);inspect(null);change(null);go('challenges')
  }
  function prepare(item,other){
    changePool(item.pool);chooseEvent(item);setPaid(false);setStrategy('even')
    setInvitation({id:item.id,person:{...other,total:item.total}})
    setMode('friend');go('trial')
  }
  function invite(other,back=false){
    if(other?.otherGroup&&!other.together)return null
    return <ChallengeButton box={box} locked={busy} person={other} event={event} pool={pool} best={record.best} club={club}
      back={back} open={()=>showChallenges(box.pending(other.id,event,pool)?.id)}/>
  }
  function startMeet(meet,item){
    target.current=null
    changePool(meet.pool)
    chooseEvent(item)
    ask({action:'trial-start',meetId:meet.id,pool:meet.pool,stroke:item.stroke,distance:item.distance,avatarRevision:player.revision})
  }
  function start(item,line){
    if(item.relay){setRelay({item,line});return}
    if((challenge&&!rival?.total)||(hunting&&!line))return
    target.current=line
    changePool(item.pool)
    chooseEvent(item)
    ask({action:'trial-start',...(challenge&&{opponentId:rival.id,opponentTotal:rival.total,...(invitation&&{challengeId:invitation.id})}),
      ...(levels.includes(line?.id)&&{chase:{id:line.id,category:line.category,total:line.total}}),
      ...(item.distance>=100&&(!line||hunting)&&{plan:strategy}),...(!challenge&&!line&&paid&&canTrain&&{price:rules.trial}),pool:item.pool,stroke:item.stroke,distance:item.distance,avatarRevision:player.revision})
  }
  function leave(){
    if(guard.current()){change(null);fail(null)}
  }
  function complete({moves,simulate}){
    change({...round,finished:true,simulating:simulate})
    ask({action:'trial-finish',id:round.active.id,...(simulate?{simulate:true}:{moves})})
  }
  if(relay)return <section className="pb-room" ref={root}>
    <button type="button" onClick={()=>setRelay(null)}>← Rekordboken</button>
    <RelayChallenge {...relay} player={player} save={save} person={person} progress={progress.now} club={club}/>
  </section>
  return <section className="pb-room" ref={root} aria-label={tab==='tour'?'Tävlingskalender':'Testlopp, personbästa och träningsresultat'}>
    {!live&&<div className="pb-between pb-top">
      <button type="button" disabled={busy} onClick={back}>← {['book','duel'].includes(panel)?'Klubbrummet':homeLabel}</button>
      {initial==='tour'&&tab!=='tour'?<button type="button" disabled={busy} onClick={()=>{
        inspect(null);change(null);go('tour')
      }}>Till tävlingen</button>:<span>SWIM <b>LEGENDS</b></span>}
    </div>}
    {error&&tab!=='practice'&&tab!=='gym'&&<div className="sc-error" role="alert">{error.message}
      <button type="button" onClick={()=>ask(error.retry)}>Försök igen</button>
      {live&&<button type="button" onClick={leave}>Avsluta</button>}</div>}
    {live&&round.finished&&busy&&<p role="status">{round.simulating?'Simulerar loppet…':'Sparar din tid…'}</p>}
    {live&&!round.finished&&<Arena opponent={round.opponent} target={round.target} attempt={round.active} person={round.person} complete={complete} leave={leave}/>}
    {(round?.result||history)&&<Score cabinet={()=>{change(null);showCabinet(n=>n+1)}} special={special} goal={targetGoal} target={history?.chase?chaseTarget(history.chase):round?.target} {...{pool,event,history}} result={history||round.result} temporary={round?.temporary}
      person={round?.person||person} tour={tab==='tour'} rivals={round?.active?.tour?.rivals} opponent={round?.opponent}
      previous={history?history.ghost||(!history.chase&&!sameTime(history,record.best)?record.best:null):round.active.ghost}
      train={train&&((mode)=>train({mode,event,pool}))}
      invited={!!round?.active.challengeId} retry={()=>{
        if(round?.active.challengeId)return showChallenges(round.active.challengeId)
        change(null);inspect(null);if(tab!=='tour'&&tab!=='book'&&!history?.chase)go('trial')
      }} records={()=>{setInvitation(null);change(null);inspect(null);go('records')}}>
      {round?.opponent&&invite(round.opponent,!!round.active.challengeId)}
    </Score>}
    {!round&&!history&&book?.tech&&['trial','tour','book'].includes(tab)&&<div className="pb-award">
      <b>{techSuit(book.tech.id)?.name} · {book.tech.left?book.tech.left+' lopp kvar':'Utsliten'}</b>
      <span>{book.tech.left?'Ett sparat lopp sliter på dräkten, även vid simulering.':'Du kan fortsätta utan kompressionsbonus eller ersätta dräkten i Simbutiken.'}</span>
    </div>}
    {initial==='tour'&&<div hidden={!!round||tab!=='tour'}>
      {book&&tour?<Tour career={progress.now} changes={changes} {...{cabinet,week,panel,person,book,player,initialMeet}} tour={save?tour:{...tour,today:demoDay||tourDay()}}
        request={ask} start={startMeet} busy={busy||!!error} test={(meet,item)=>{
          changePool(meet.pool);chooseEvent(item);go('trial')
        }}/>:!error&&<p role="status">Hämtar tävlingar…</p>}
    </div>}
    {!round&&!history&&tab!=='tour'&&<>
      <div className="pb-heading">
        <div className="pb-who"><Illustration model={model} view="face"/>
          <div><span className="pb-eyebrow">{player.nickname} · Swim Legends</span>
            <h2>{tab==='challenges'?'Utmaningar':tab==='trial'?invitation?'Kompisduell':'Testlopp':tab==='records'?'Mina PB':tab==='book'?'Rekordboken':'Min resultatutveckling'}</h2></div></div>
        <div className="pb-actions">{['trial','challenges','records','book','practice','gym'].map(t=>
          <button type="button" key={t} aria-pressed={tab===t} disabled={busy} onClick={()=>{setInvitation(null);focus(null);if(t==='book'&&tab!=='book')select({...selection,code:key});go(t)}}>
            {t==='challenges'?<>Utmaningar {!!box.count&&<b className="dc-badge">{box.count}</b>}</>:t==='trial'?'Testlopp':t==='records'?'★ Mina PB':t==='book'?'Rekordboken':t==='gym'?'Gymmet':<>Tränings&shy;resultat</>}</button>)}</div>
      </div>
      {(tab==='practice'||tab==='gym')&&<PracticeResults key={tab} gym={tab==='gym'} initial={initialPractice?.gym&&tab==='practice'?null:initialPractice} train={trainPractice}
        {...{save,demoKey,demoMemory,onRevoked}}/>}
      {tab!=='practice'&&tab!=='gym'&&!book&&!error&&<p role="status">Hämtar dina tider…</p>}
      {tab==='book'&&book&&<RecordBook {...{selection,select,book,player,save}} challenge={start} locked={busy||!!error}/>}
      {tab==='challenges'&&book&&<ChallengeBoard {...{box,book,club,prepare}} target={focusDuel}
        create={()=>{setMode('friend');duel.choose(null);setPaid(false);go('trial')}}/>}
      {['trial','records'].includes(tab)&&book&&<div className="pb-panel">
        {invitation?<><div className="pb-between"><h3>{eventLabel(event)} · {pool} m bassäng</h3>
          <button type="button" disabled={busy} onClick={()=>showChallenges(invitation.id)}>← Utmaningar</button></div>
          <Matchup person={person} opponent={rival} mine={record.best?.total}/>
          <p>Du möter tiden från inbjudan. Ni ser båda din sluttid när du går i mål.</p>
        </>:<>
        <div className="pb-settings">
          <label>Gren<select disabled={busy} value={key} onChange={e=>chooseEvent(events.find(it=>trialKey(pool,it)===e.target.value))}>
            {events.map(it=><option key={trialKey(pool,it)} value={trialKey(pool,it)}>
              {eventLabel(it)}{recordsFor(book,trialKey(pool,it)).best?'  ★':''}</option>)}
          </select></label>
          <div>Bassäng<div className="pb-actions">{[25,50].map(n=>
            <button type="button" key={n} disabled={busy} aria-pressed={pool===n} onClick={()=>{
              if(n!==pool){pick(null);duel.choose(null)}
              changePool(n)
              if(stroke==='medley'&&distance<4*n)meters(4*n)
            }}>{n} m</button>)}</div></div>
        </div>
        {tab==='trial'&&<div className="pd-modes" role="group" aria-label="Välj motstånd">
          {[['pb','Mitt PB'],['friend','Simmarkompis'],['chase','Rekordjakten']].map(([id,label])=>
            <button type="button" key={id} aria-pressed={mode===id} disabled={busy} onClick={()=>setMode(id)}>{label}</button>)}
        </div>}
        {tab==='records'?<>{progress.now&&<ClassBests {...{book,progress,changes,model}} code={key}/>}
          <Times key={key} {...{record,pool,person,event,pick,picked,inspect}}/></>:challenge?
          <><DuelPicker {...{duel,person,busy,club}} best={record.best} demo={!save}/>
          {rival&&invite(rival)}
          {rival&&!rival.total&&!record.best&&<button type="button" onClick={()=>setMode('pb')}>Sätt din första tid →</button>}</>:hunting?
          <ChasePicker {...{targets,selected,busy}} category={selection.category} best={record.best}
            choose={patch=>select({...selection,code:key,...patch})}/>:<div className="pb-start">
          <div className="pb-lanes">
            <div><i>4</i><Illustration model={model} view="face"/><span>Din avatar<b>{player.nickname}</b></span></div>
            <div><i>5</i>{record.best&&<Illustration model={model} view="face"/>}<span>{record.best?'Mitt PB':'Ledig bana'}
              <b>{record.best?seconds(record.best):'Första loppet'}</b></span></div>
          </div>
          <div className="pb-how"><span className="pb-eyebrow">{strokeName(stroke)} · {distance/pool===1?'En längd':distance/pool+' längder'}</span>
            <h3>{record.best?'Utmana ditt PB':'Sätt din första tid'}</h3>
            <p>{record.best?'På bana 5 simmar din skugga med dina bästa mellantider. ':''}
              Tryck på grönt vid start{distance>pool?' och vid varje vändning':''} eller välj att simulera loppet i nästa steg.</p>
          </div>
        </div>}
        </>}
        {tab==='trial'&&(!challenge||!!rival?.total)&&<>
        {distance>=100&&<div className="pb-strategy">
          <div className="pb-between"><strong>Loppstrategi</strong><span>Uthållighet {progress.now?.scores.find(s=>s.id==='endurance')?.value??'–'}/100</span></div>
          <div role="group" aria-label="Loppstrategi">{Object.entries(strategies).map(([id,s])=>
            <button type="button" key={id} disabled={busy} aria-pressed={strategy===id}
              onClick={()=>setStrategy(id)}>{s.label}</button>)}</div>
          <small>{strategies[strategy].hint}</small>
        </div>}
        {targetGoal&&<strong className="spec-goal">Mitt mål · {kmTime(targetGoal.time)} {record.best?.total<=targetGoal.time?'✓':''}</strong>}
        {challenge?<RaceRewards kind="duel" week={week}/>:!hunting&&strokes.includes(stroke)&&<label className="spec-price">
          <input type="checkbox" checked={paid&&canTrain} disabled={!canTrain||busy} onChange={e=>setPaid(e.target.checked)}/>
          <span>Träna {strokeName(stroke).toLowerCase()} · {rules.trial.energy} energi
            <small>+{rules.trial.gainz} Gainz i tajming
              {practiceRate>0&&' · ★ +'+practiceRate.toLocaleString('sv-SE')+' % i simsättet'} · {energy} energi kvar före loppet</small></span>
        </label>}
        <button type="button" className="sc-primary pb-launch" disabled={busy||!!error||(hunting&&!selected)} onClick={()=>start({...event,pool},hunting?selected:null)}>
          {busy?'Förbereder loppet…':challenge?'Starta duell i 3D':hunting?selected?'Utmana '+selected.id+' i 3D':'Välj ett rekord':record.best?'Kör testlopp mot mitt PB':'Kör testlopp i 3D'} <span>→</span>
        </button>
        <p className="pb-disclaimer">{challenge?'Spela själv eller simulera. Båda räknas vid målgång.':!hunting&&paid&&canTrain?'Energi dras i mål om du spelar eller simulerar.':'Gratis · Inga XP, Gainz eller mynt.'} Speltiderna hålls skilda från dina riktiga resultat.</p>
        </>}
      </div>}
      {tab==='records'&&book&&<div className="pb-index">
        <h3>Alla mina grenar</h3>
        {[25,50].map(course=>{
          const swims=trialEvents(course).filter(it=>recordsFor(book,trialKey(course,it)).best)
          if(!swims.length)return null
          return <React.Fragment key={course}>
            <span className="pb-eyebrow">{course} m bassäng</span>
            <div>{swims.map(it=>{
              const other=trialKey(course,it)
              return <button type="button" key={other} aria-pressed={key===other} disabled={busy}
                onClick={()=>{changePool(course);chooseEvent(it);root.current.scrollIntoView({block:'start'})}}>
                {eventLabel(it)} <b>{seconds(recordsFor(book,other).best)}</b></button>
            })}</div>
          </React.Fragment>
        })}
        <p>Här samlas dina testlopp, tävlingsresor och individuella KM-lopp. Lagkapp och övningar har egna resultat.</p>
      </div>}
    </>}
  </section>
}
