import { useViewReady } from './legends-view-timing.js'
import { avatarCategory, playerCategory } from '../shared/legends-player.js'
import CoachPlan from './legends-coach-plan.jsx'
import { venues,venueFor } from '../shared/legends-venues.js'
import { venueBackdrop } from './legends-graphics/venue-room.js'
import { clubBackdrop } from './legends-graphics/gym-room.js'
import { defaultEnergyRules,energySources,weeklySources } from '../shared/legends-energy.js'
import { gamePortrait } from './legends-illustration.jsx'
import React, { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { stations, stationFor, exercises, level, roundLimits, roundRules, scoreMoves, shotPoints, trainingView, trainingAction } from '../shared/legends-training.js'
import { product, families, stationGainz, kitTier, equipmentName } from '../shared/legends-shop.js'
import { Academy, AcademyPlay, AcademyResult } from './legends-academy.jsx'
import { deferredPanel, deferredExport } from './deferred-panel.jsx'
import { trainingArtist } from './legends-graphics/index.js'
import { careerProgress,gameXp } from './legends-graphics/development.js'
import { progressTurnLevel } from '../shared/legends-turn.js'
import { progressUnderwaterLevel } from '../shared/legends-underwater.js'
import { huntRewards,personalLimit } from '../shared/legends-hunt.js'
import { HuntLink } from './legends-hunt.jsx'
import { Sprite, face } from './legends-wardrobe.jsx'
import { shopOutfit } from '../shared/legends-outfit.js'
import { openDemoTraining, demoDevelopment, demoLevels, demoPoints, demoWeek, demoTraining, storeDemoTraining } from './legends-demo.js'
import { useNewEnergyDay } from './legends-energy-day.js'
import { EnergyClock } from './legends-speech.jsx'
import LegendsFaq from './legends-faq.jsx'
import './legends-training.css'

import { useLevelRules,usePublished } from './legends-studio-context.js'
import { GymStage, StrengthProfile, GymCards, GymLoad, PushupLoad, GymResult, startLoad } from './legends-gym.jsx'
import { gymConfig, gymLoad, gymMetric, gymModes, gymWindow, gymPeriod, liftMode } from '../shared/legends-gym.js'
import { strengthProgress } from '../shared/legends-strength.js'

const QuickTurn=deferredPanel(()=>import('./legends-quick-turn.jsx'),'Öppnar vändningar…')
const QuickExchange=deferredPanel(()=>import('./legends-quick-exchange.jsx'),'Öppnar växlingar…')
const QuickRhythm=deferredPanel(()=>import('./legends-quick-rhythm.jsx'),'Öppnar övningen…')
const Shop=deferredPanel(()=>import('./legends-shop.jsx'),'Öppnar Simbutiken…')
const LoadoutButton=deferredExport(()=>import('./legends-shop.jsx'),'LoadoutButton','Hämtar utrustning…')

function DemoCenter(key,shop,rules,memory,levels,gym,special,raceClass,favoriteStroke,technique) {
  const week=demoWeek
  return body=>{
    const {state,revision}=body.action==='center'?openDemoTraining(key,memory,rules,levels):demoTraining(key,memory)
    const before=state.round?.turn||state.round?.breakout?
      careerProgress(demoDevelopment(state.gainz,state,rules,levels).now,{levels,strokeCurve:special?.curve}):null
    const turnLevel=state.round?.turn?progressTurnLevel(before):undefined
    const underLevel=state.round?.breakout?progressUnderwaterLevel(before,state.round.breakout.stroke):undefined
    let {next,...response}=trainingAction({state,revision,week,shop,gym,levels,special,raceClass,favoriteStroke,technique,turnLevel,underLevel,huntGroup:'demo',points:demoPoints},body,Date.now(),String(revision+1))
    if(body.hunt||body.action==='round-end'&&state.round?.hunt){
      const current=response.center.hunt.week
      const team={group:'demo',others:[[{week:current,group:'demo',stars:personalLimit}]]}
      const award=huntRewards(next??state,current,team)
      response.center.teamHunt={...award.progress,demo:true}
      response.center.huntCaps=award.state.huntCaps??[]
      if(award.state!==state){
        next=award.state
        response.center.revision=revision+1
      }
    }
    if(next){
      const credited=demoLevels(next,levels,revision)
      if(credited!==next)Object.assign(response.center,trainingView(credited,week,demoPoints,revision+1,shop))
      storeDemoTraining(key,memory,{state:credited,revision:revision+1})
    }
    return response
  }
}

const exerciseName=(mode,venue)=>mode==='pullup'&&venue==='outdoor'?'Pullups':exercises[mode].title

function Canvas({model,mode,tier=0,extra,artist,kg,venue}) {
  const ref=useRef(null)
  const technique=usePublished('technique')?.value.freestyle
  useLayoutEffect(()=>{
    const head={}
    const draw=trainingArtist(ref.current,model,mode,tier,product(extra),head,technique,kg,venue)
    let last={f:mode==='turn'?.45:.29,effort:mode==='pullup'?.24:0}
    draw(last)
    if(artist)artist.current=frame=>{last=frame;draw(frame)}
    if(mode!=='turn')return gamePortrait(model,false,portrait=>{head.current=portrait;draw(last)})
  },[model,mode,tier,extra,artist,technique,kg,venue])
  return <canvas aria-hidden="true" ref={ref} />
}
function GymInterior({banner=false,venue}){
  const ref=useRef(null)
  const width=banner?1200:960,height=width*.54
  useLayoutEffect(()=>{
    const paint=venue?venueBackdrop:clubBackdrop
    paint(ref.current.getContext('2d'),width,height,venue)
  },[width,height,venue])
  return <div className={banner?'gym-panorama':'gym-interior'} aria-hidden="true"><canvas ref={ref} width={width} height={height}/></div>
}
function Coin({value}){
  return <span className="tc-coins"><span aria-hidden="true">S</span>{value.toLocaleString('sv-SE')} mynt</span>
}
function Meter({value}){
  return <div className="tc-track" aria-hidden="true"><i style={{width:Math.min(value,100)+'%'}} /></div>
}
function Skill({value=0,mode}){
  return <div className="tc-skill">
    <div><b>{exercises[mode].skill} · Nivå {level(value)}</b><span>{value%100} / 100 Gainz</span></div>
    <Meter value={value%100}/>
  </div>
}
function StationCard({area,center,playingModel,onChoose}){
  const row=center.areas[area.id]
  const mode=area.modes[0]
  const gains=stationGainz(center,area)
  return <button type="button" className={'tc-card tc-'+area.id} onClick={onChoose}>
    <Canvas mode={mode} model={playingModel} tier={kitTier(center,area)} extra={center.extras[mode]}/>
    <div className="tc-card-copy">
      <small>{area.id==='dryland'?'Vid läktaren':area.name} · nivå {level(gains)} · {gains} Gainz</small>
      <b>{area.title} <span>→</span></b>
      <div className="tc-details"><span>{row.rest?'Vila / ledigt':row.target?row.done+' av '+row.target+' pass':'Veckomål saknas'}</span>
        <strong>{row.target&&!row.rest?'+'+row.earned+' energi':center.energy?'Använd energi':'Öva fritt'}</strong></div>
      <Meter value={row.target&&!row.rest?row.done*100/row.target:0}/>
      <span>{(area.id==='dryland'?venues.deck.modes:area.modes).map(id=>exercises[id].title).join(' · ')}</span>
      {area.id==='strength'&&<strong className="gym-record">{Object.keys(center.bests).some(key=>key in gymModes||key==='weighted')?'Se dina gymrekord →':'Sätt ditt första gymrekord'}</strong>}
    </div>
  </button>
}

function Stage(props){
  return Object.hasOwn(gymModes,props.mode)?<GymStage {...props} Canvas={Canvas}/>:<Canvas {...props}/>
}

function Play({model,mode,venue,tier,extra,onComplete,lift,best}){
  const [ready,setReady]=useState(false),[step,setStep]=useState(0),[held,setHeld]=useState(false),[feedback,setFeedback]=useState('')
  const [lifts,setLifts]=useState([])
  const clock=useRef(null),artist=useRef(null),needle=useRef(null),input=useRef(null),controls=useRef(null)
  const finish=useRef(onComplete)
  const rules=roundRules(mode,tier,extra,lift)
  const zone=gymWindow(rules,step),stop=useRef(false)
  const streakHits=step+Number(!!lifts[step])
  useLayoutEffect(()=>{finish.current=onComplete})
  useEffect(()=>{
    const {count,target,hold}=rules
    const moves=Array(rules.streak?1:count).fill(null),accepted=[]
    let repStart=0,period=gymPeriod(rules,0)
    stop.current=false
    let id, rep=0, press=null, time=-1400, previous=performance.now(), lastHit=-Infinity, lastShot=0, drawnRep=-1
    const reduced=window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const resume=()=>{previous=performance.now()}
    document.addEventListener('visibilitychange',resume)
    function record(duration){
      if(rep>=count||moves[rep]!==null)return
      const value=Math.min(period,Math.max(0,Math.round(duration)))
      moves[rep]=value
      lastShot=lift?.pb?shotPoints(rules,value,rep):scoreMoves(rules,moves).scores[rep]
      lastHit=time
      if(lift?.pb){
        accepted[rep]=!!lastShot
        setLifts(accepted.slice())
        setFeedback(lastShot?'Godkänd!':value/period<target?'Lite för tidigt':'Lite för sent')
        return
      }
      setFeedback(lastShot&&!shotPoints(rules,value,rep)?'Räddad! +50':lastShot?'+'+lastShot+' · '+(lastShot>=85?'Perfekt!':'Bra!'):value/period<target?'Lite för tidigt':'Lite för sent')
    }
    function down(){
      if(time<0||press!==null||moves[rep]!==null)return
      if(hold){press=time;setHeld(true)}
      else record(time-repStart)
    }
    function up(){
      if(press===null)return
      record(time-press)
      press=null;setHeld(false)
    }
    function finishStreak(){
      if(press!==null||!rules.streak)return
      if(moves[rep]!==null){
        stop.current=true
        setFeedback('Sparar serien…')
      }else if(rep>0){
        controls.current=null
        cancelAnimationFrame(id)
        finish.current(moves.slice(0,rep))
      }
    }
    controls.current={down,up,finishStreak}
    function frame(now){
      if(!document.hidden)time+=Math.min(100,Math.max(0,now-previous))
      previous=now
      if(time<0){
        clock.current.style.transform='scaleX('+(-time/1400)+')'
        id=requestAnimationFrame(frame)
        return
      }
      if(!rep && time<120)setReady(true)
      if(time>=repStart+period){
        if(press!==null)up()
        const end=rules.streak&&(stop.current||!shotPoints(rules,moves[rep],rep))
        if(++rep===count||end){controls.current=null;finish.current(moves.slice(0,rep));return}
        repStart+=period
        period=gymPeriod(rules,rep)
        if(rules.streak)moves.push(null)
        setStep(rep);setFeedback('')
      }
      const elapsed=time-repStart,f=elapsed/period
      const phase=!hold?f:press!==null?(time-press)/period:(moves[rep]||0)/period
      const depth=lift?Math.min(1,phase/(target-gymWindow(rules,rep))):phase/target
      // Slightly slower return under load and on the last repetitions.
      // Keep effort inside the original clock so the difficulty stays fair.
      const returnMs=lift?Math.min(period*.28,490+Math.min(140,lift.kg*2)+95*rep/count):400
      const effort=depth*Math.max(0,press===null?1-(time-lastHit)/returnMs:1)
      clock.current.style.transform='scaleX('+(1-f)+')'
      needle.current.style.transform='translateX('+(100*phase)+'cqw)'
      if(!reduced||rep!==drawnRep){
        artist.current({i:rep,target,f:reduced?target:f,effort:reduced?0:Math.min(1,effort),age:reduced?1:Math.min(1,(time-lastHit)/(period*.35)),hit:lastShot>0,active:true})
        drawnRep=rep
      }
      id=requestAnimationFrame(frame)
    }
    input.current.focus({preventScroll:true})
    id=requestAnimationFrame(frame)
    return ()=>{controls.current=null;cancelAnimationFrame(id);document.removeEventListener('visibilitychange',resume)}
  },[tier,mode,extra,lift?.kg,lift?.pb,lift?.window,lift?.endurance,lift?.capacity])
  return <div className="tc-live">
    <div className="tc-details"><strong>{exerciseName(mode,venue)} · {step+1}{!rules.streak&&' / '+rules.count}</strong>
      <b role="status">{!ready?'Gör dig redo…':feedback||(rules.hold?(held?'Släpp i grönt':'Håll in direkt'):'Sikta på grönt')}</b></div>
    <div className="tc-round-time" aria-hidden="true"><i ref={clock}/></div>
    <Stage venue={venue} model={model} mode={mode} tier={tier} extra={extra} artist={artist} lift={lift} best={best}/>
    {rules.streak?<div className="gym-streak" aria-live="polite">
      <b>{streakHits} i rad</b>
      <span>Tempo ×{(rules.period/gymPeriod(rules,step)).toFixed(2).replace('.',',')}</span>
      <span>{!best?'Första serien':streakHits>best?'PB +'+(streakHits-best):'PB '+best}</span>
    </div>:lift?.pb&&<div className="gym-lifts">{Array.from({length:rules.count},(_,i)=>
      <span key={i} data-hit={lifts[i]??(step>i?false:'wait')} aria-current={step===i?'step':undefined}>
        {lifts[i]?'✓ ':step>i||lifts[i]===false?'× ':''}Rep {i+1}
      </span>)}</div>}
    <div className="tc-gauge" aria-hidden="true">
      <span style={{left:(rules.target-zone)*100+'%',width:zone*200+'%'}}/>
      <i ref={needle}/>
    </div>
    <button className="sc-primary tc-input" type="button" ref={input}
      onContextMenu={e=>e.preventDefault()}
      onPointerDown={e=>{if(e.isPrimary && e.button===0){e.currentTarget.setPointerCapture(e.pointerId);controls.current?.down()}}}
      onPointerUp={e=>{if(e.isPrimary)controls.current?.up()}}
      onPointerCancel={()=>controls.current?.up()} onBlur={()=>controls.current?.up()}
      onKeyDown={e=>{if(['Space','Enter'].includes(e.code)){e.preventDefault();if(!e.repeat)controls.current?.down()}}}
      onKeyUp={e=>{if(['Space','Enter'].includes(e.code)){e.preventDefault();controls.current?.up()}}}
      onClick={e=>{if(!e.detail){controls.current?.down();controls.current?.up()}}}>
      {!ready?'Redo…':feedback?'Vänta…':rules.hold?(held?'Släpp!':'Håll in'):rules.tap+'!'}
    </button>
    {rules.streak&&<button type="button" disabled={held||(!step&&!lifts[step])||lifts[step]===false||stop.current} onClick={()=>controls.current?.finishStreak()}>Avsluta serien</button>}
    <p>{rules.guide}</p>
  </div>
}

function EnergyDetails({center,rules}){
  const bonus=center.energyBonus
  if(!bonus)return null
  if(center.energyUnavailable||bonus.week!==center.week||!bonus.day)return <p role="status">Uppdatera träningen för att hämta dina energibonusar.</p>
  const earned=Object.values(bonus.awards).reduce((sum,n)=>sum+n,0)
  return <details className="tc-bonuses">
    <summary>Dagsenergi +{bonus.today} · Veckobonusar +{earned}
      <EnergyClock daily={rules.daily}/>
    </summary>
    <p>{bonus.today?'Du har fått '+bonus.today+' i dagsenergi idag.':'Du fick ingen dagsenergi idag.'} Ett nytt dygn börjar vid midnatt svensk tid. Dagsenergin sparas även när du inte spelar.</p>
    <p>Du fick {bonus.welcome} i startenergi.</p>
    <p>Du kan få varje bonus en gång per vecka. En ny vecka börjar på måndag.</p>
    {weeklySources.map(id=>{
      const paid=bonus.awards[id]
      const amount=paid??rules[id]
      return <div key={id} data-paid={paid>0}>
        <strong>{energySources[id].label}</strong>
        <b>{!amount?'Avstängd':paid?'✓ +'+paid:'+'+amount}</b>
        <small>{paid>0?'Tillagd i din energi':energySources[id].hint}</small>
      </div>
    })}
    <p>Använd 5 energi för att få 5 Gainz och 3 XP. Du väljer själv när du vill spela.</p>
  </details>
}

function TrainingLinks({pending,firstStart,open,academy}){
  const link=(name,detail,action)=><button type="button" disabled={pending} onClick={action}>
    <span><strong>{name}</strong><small>{detail}</small></span><span aria-hidden="true">→</span>
  </button>
  return <div className="tc-programs">
    <section>
      <h3>Egen träning</h3>
      <div>
        {link('Startträning · 25 m',firstStart?'Tajma startsignalen':'Börja här med din första start',()=>open('start'))}
        {link('Startakademin','Från start till målgång',academy)}
        {link('Specialträning','Simsätt och egna tidsmål',()=>open('special'))}
        {link('Testlopp','Försök slå ditt spel-PB',()=>open('trial'))}
      </div>
    </section>
    <section>
      <h3>Lagträning</h3>
      <div>
        {link('Träna växlingar','Norrlandscupen · Hela laget',()=>open('club',{panel:'cup',trainCup:true}))}
        {link('Övningslagkapp','4 × 25 m · Eget övningslag',()=>open('relay'))}
      </div>
    </section>
  </div>
}

export default function TrainingCenter({initialCoach,fromProgress,homeLabel='Simhallen',initialGym=false,initialVenue,day,player,playingModel=player.model,showProgress,save,demoKey,back,openActivity,guard,onRevoked,initialShop,initialAcademy,initialDrill,initialStroke,onProgress,openStudio,showPractice,fromPractice,demoMemory,progress,advise,free,openHunt,openClub,openCaps,fromCenter}){
  const publishedShop=usePublished('shop')
  const energyRules=usePublished('energy')?.value||defaultEnergyRules
  const levels=useLevelRules()
  const publishedGym=gymConfig(usePublished('gym')?.value)
  const publishedSpecial=usePublished('special')?.value
  const techniques=usePublished('technique')?.value
  const [demo]=useState(()=>save?null:DemoCenter(demoKey&&demoKey+'-training',publishedShop,energyRules,demoMemory,levels,publishedGym,publishedSpecial,playerCategory(player.model),player.model.favoriteStroke,techniques))
  const [center,setCenter]=useState(null), [limit,setLimit]=useState(initialAcademy||initialDrill?0:100)
  useViewReady('training',!!center)
  const [academy,setAcademy]=useState(initialAcademy)
  const [area,setArea]=useState(null), [mode,setMode]=useState(initialDrill||(initialAcademy?'launch':null))
  const [shop,setShop]=useState(initialShop?'swim':null)
  const [fromHome,setFromHome]=useState(initialShop)
  const [game,setGame]=useState(null),[result,setResult]=useState(null)
  const [classicTurn,setClassicTurn]=useState(false),[no3d,setNo3d]=useState(false)
  const quickTurn=mode==='turn'&&!classicTurn&&!shop&&!academy&&!!area
  const hunting=mode==='hunt'
  const rhythm=academy&&(mode==='breakout'||mode==='finish'||hunting)
  const exchange=academy&&mode==='exchange'
  const quick=quickTurn||rhythm||exchange
  const QuickDrill=exchange?QuickExchange:QuickRhythm
  const skill=exchange?'launch':'fifteen'
  const [preferred,setPreferred]=useState(initialVenue)
  const venue=venueFor(mode,preferred),room=venues[venue]
  const [loadout,setLoadout]=useState(null)
  const config=center?.gym||publishedGym
  const gymStart=fromPractice?.gym
  const [pending,setPending]=useState(false), [error,setError]=useState(null)
  const view=useRef(null),locked=useRef(false)
  const live=game&&!result
  // The quick drill keeps one canvas and one tap target for every retry.
  const roundScreen=quick?null:result||game
  useLayoutEffect(()=>{
    guard.current=()=>!locked.current&&(!live||window.confirm('Avsluta omgången? Du behåller din ospelade energi.'))
    return ()=>{guard.current=null}
  },[live,guard])
  useLayoutEffect(()=>{
    const node=view.current
    const dialog=node.closest('dialog')
    if(dialog)dialog.scrollTop=0
    else if(!quick&&live)node.querySelector('.sa-live,.tc-live')?.scrollIntoView({block:'center',behavior:'instant'})
    else if(node.getBoundingClientRect().top<0)node.scrollIntoView({block:'start'})
  },[area,roundScreen,shop,academy,quick])

  async function send(body){
    if(locked.current)return
    locked.current=true;setPending(true);setError(null)
    try{
      const data=await (demo||save)(body)
      if(!data.center)throw new Error('Träningscentret kunde inte öppnas.')
      if(demo && body.wearRevision!==undefined){
        data.outfit={model:shopOutfit(player.model,product(body.product),body),revision:player.revision+1}
      }
      if(body.action!=='round-start')onProgress(data)
      setCenter(old=>body.action==='round-start'&&hunting?{...data.center,teamHunt:old.teamHunt}:data.center)
      if(data.roundId){setGame(data.roundId);setResult(null)}
      if(data.result){
        const {through=1,coins=0,energy=0}=center?.levelRewards||{}
        const award=data.center.levelRewards
        const bonus=award?.through>through?{level:award.through,coins:award.coins-coins,energy:award.energy-energy}:null
        setResult({...data.result,levelBonus:bonus})
      }
      return data
    } catch(e) {
      if(e.status===403)onRevoked?.()
      const staleLoad=body.gym&&e.status===400
      setError({text:e.message||'Kunde inte spara.',body,refresh:e.status===409||staleLoad||['gear','equip','coach-train'].includes(body.action)})
    } finally {locked.current=false;setPending(false)}
  }
  function complete(moves){send({action:'round-end',roundId:game,moves,revision:center.revision})}
  function resetQuick(){
    setGame(null);setResult(null);setError(null)
  }
  const suggested=initialDrill&&stations.find(s=>s.id!=='swim'&&s.modes.includes(initialDrill))
  function load(){
    setGame(null);setResult(null)
    if(gymStart||initialGym||suggested||initialVenue){
      const startMode=gymStart?liftMode(gymStart):initialDrill||venues[initialVenue]?.modes[0]
      send({action:'center'}).then(data=>{
        if(data)choose(stationFor(startMode)||stationFor('squat'),startMode,data.center,gymStart,initialVenue)
      })
      return
    }
    if(initialDrill){setMode(initialDrill);setLimit(0)}
    else setMode(initialAcademy?'launch':null)
    setAcademy(initialAcademy)
    setArea(initialDrill==='turn'?stations.find(s=>s.id==='swim'):null)
    send({action:'center',...(initialDrill==='hunt'&&{hunt:true})})
  }
  useEffect(()=>{load()},[])
  useNewEnergyDay(day,pending||live||!!error,()=>send({action:'center',...(hunting&&{hunt:true})}))
  function choose(s,m=s.modes[0],source=center,metric,location){
    if(locked.current)return
    setPreferred(location)
    setLoadout(s.id==='strength'?startLoad(m,source,source.gym||publishedGym,metric):null)
    setShop(null);setFromHome(false);setArea(s);setMode(m)
    if(!location||venue!==location||!area)setLimit(free&&initialDrill===m?0:s.id==='strength'||location||initialDrill===m?5:source.energyBonus&&!source.earned?25:100)
    else if(s.id==='strength')setLimit(n=>Math.min(n,5))
  }
  function visit(location,id=venues[location].modes[0]){
    choose(stationFor(id),id,center,null,location)
  }
  function leave(){
    if(!guard.current())return
    setError(null)
    if(shop){if(fromHome)back();else setShop(null)}
    else if(game&&!quick){setGame(null);setResult(null)}
    else if(quickTurn&&!initialDrill){resetQuick();setArea(null);setMode(null)}
    else if(academy&&!initialAcademy){resetQuick();setAcademy(false);setMode(null)}
    else if(area&&!initialDrill&&!gymStart&&!initialGym&&!initialVenue){setArea(null);setMode(null)}
    else back()
  }
  const station=academy?stations.find(s=>s.id==='swim'):area
  const row=station&&center?.areas[station.id]
  const tier=row?kitTier(center,station):0
  const extra=area&&center?.extras[mode]
  const accessory=families.find(f=>f.mode===mode)
  const strength=area?.id==='strength'&&loadout&&strengthProgress(mode,center,config)
  const pushup=mode==='pushup'
  const lift=pushup&&loadout?.pb?{kg:0,pb:true,endurance:center.pushupEndurance}:strength?{...loadout,window:config[mode].window,endurance:center.pullupEndurance,
    capacity:live?center.liftCapacity:strength.capacity}:null
  const metric=pushup?'pushup':lift&&gymMetric(mode,lift.kg)
  const history=showPractice&&(()=>showPractice({gym:metric}))
  const best=center?.bests?.[metric]?.value||0
  const rules=!academy&&mode&&roundRules(mode,tier,extra,lift)
  const tempo=i=>Math.round(100*rules.speed*rules.period/gymPeriod(rules,i))
  const reward=row&&!lift?.pb?Math.min(limit,center.energy):0
  const record=area&&center?.records[mode+'-'+tier]
  const score=area&&center?.gainz[mode]||0
  const areaGainz=result&&stationGainz(center,station)
  const areaUp=result&&level(areaGainz)>level(areaGainz-result.energy-result.bonus)
  const request=(action,set=lift)=>send({action,mode,tier,limit:set?.pb?0:limit,revision:center.revision,...(set&&{gym:{kg:set.kg,pb:set.pb}})})
  function attempt(set){
    setLoadout(set)
    request('round-start',set)
  }
  const directEntry=!!(initialGym||initialVenue||suggested)
  const backLabel=(game&&!quick)||(shop&&area)?'Övning':
    initialDrill==='hunt'?fromCenter?'Träningscenter':homeLabel:fromProgress?'Min utveckling':fromPractice?'Träningsresultat':directEntry?homeLabel:initialDrill?'Testlopp':(area&&!initialGym)||(academy&&!initialAcademy)||(shop&&!fromHome)?'Träningscenter':homeLabel
  return <section className="tc" ref={view} aria-label={academy?'Startakademin':shop?'Simbutiken':'Träningscenter'}>
    {!shop&&!academy&&(!area||lift||room)&&<GymInterior venue={venue}/>}
    <div className="tc-top">
      <button type="button" disabled={pending} onClick={leave}>← {backLabel}</button>
      {center&&<Coin value={center.coins}/>}
    </div>
    {error && <div role="alert" className="sc-error">{error.text}
      {(!(error.body.turn||error.body.breakout||error.body.finish||error.body.exchange)||error.refresh)&&<button type="button" disabled={pending} onClick={()=>error.refresh?load():send(error.body)}>
        {error.refresh?'Hämta igen':'Försök igen'}
      </button>}</div>}
    {!center&&!error&&<p role="status">Hämtar din träning…</p>}
    {center&&shop&&<Shop avatarLevel={progress?.now?.level} player={player} openStudio={openStudio} initial={fromHome||!area?null:shop} center={center} pending={pending} send={send} train={choose}/>}
    {center&&hunting&&<QuickRhythm key={center.hunt.week+no3d} kind="breakout" hunt={center.hunt} flat={no3d} model={playingModel}
      initialStroke={center.hunt.stroke} progress={progress?.now} center={center} receipt={result}
      busy={pending} reset={resetQuick} finish={complete} refresh={()=>send({action:'center',hunt:true})} openStudio={openCaps} openClub={openClub}
      prepare={options=>send({action:'round-start',mode:'fifteen',tier:0,breakout:{...options,week:center.hunt.week},limit:0,revision:center.revision})}
      classic={()=>{resetQuick();setNo3d(true)}}/>}
    {center&&academy&&!hunting&&(!game||quick)&&<Academy model={playingModel} center={center} mode={mode}
      choose={id=>{if(id!==mode){resetQuick();setNo3d(false);setMode(id)}}} limit={limit} setLimit={setLimit}
      tier={tier} pending={pending||!!live} play={()=>request('round-start')} no3d={no3d}>
      {(exchange||rhythm)&&<QuickDrill key={mode} kind={mode} model={playingModel} initialStroke={initialStroke||player.model.favoriteStroke}
        progress={progress?.now}
        center={center} receipt={result} busy={pending} reset={resetQuick} finish={complete}
        prepare={(options,limit)=>send({action:'round-start',mode:skill,tier,[mode]:options,limit,revision:center.revision})}
        classic={()=>{resetQuick();setMode(skill);setLimit(0);setNo3d(true)}}/>}
    </Academy>}
    {center&&!shop&&!area&&!academy&&<>
      <div className="tc-header">
        <GymInterior banner/>
        <Sprite model={player.model} crop={face}/>
        <div><div className="sc-caption">{player.nickname} · {demo?'Exempelvecka':'Min träning'}</div>
          <h2>Träningscenter</h2></div>
        <button type="button" className="tc-refresh" disabled={pending} onClick={load} aria-label="Uppdatera träning">↻</button>
      </div>
      <div className="tc-budget">
        <div><b>ϟ {center.energy} energi kvar</b><span>Välj fritt mellan alla övningar</span></div>
        <div><strong>+{center.earned} från pass · {center.reserve} sparade</strong>
          <Meter value={center.earned}/></div>
        <p>{center.areas.swim.rest?'Vila / ledigt. Du kan använda det du har sparat.':
          Object.values(center.areas).some(s=>s.legacy)?'Du har kvar energin från tidigare regler. Från nästa vecka kan du få upp till 100 energi från pass.':
          Object.values(center.areas).some(s=>s.target)?'Dina veckomål väger lika. När du nått alla har du tjänat 100 energi.':
          center.energy?'Du kan använda din energi och få XP även utan veckomål. Välj en övning här nedanför.':
          'Du har inga veckomål just nu. Du kan alltid öva fritt och köra testlopp.'}</p>
      </div>
      <TrainingLinks pending={pending} firstStart={player.firstStart} open={openActivity}
        academy={()=>{setMode('launch');setLimit(0);setAcademy(true)}}/>
      {openHunt&&<HuntLink event={center.hunt} day={day} open={openHunt} disabled={pending}/>}
      <CoachPlan initialOpen={initialCoach} {...{player,center,send,progress}} busy={pending} advise={tip=>{
        if(tip.screen!=='center')return advise(tip)
        const {mode}=tip.options
        choose(stationFor(mode),mode)
        setLimit(0)
      }}/>
      <EnergyDetails center={center} rules={center.energyRules||energyRules}/>
      <div className="tc-areas">{stations.map(s=>
        <StationCard key={s.id} area={s} center={center} playingModel={playingModel} onChoose={()=>choose(s)}/>)}</div>
      <div className="tc-areas tc-locations">
        {['loft','outdoor'].map(id=>{
          const {name,location,modes}=venues[id]
          return <button key={id} type="button" className={'tc-card tc-'+id} disabled={pending} onClick={()=>visit(id)}>
            <Canvas mode={id==='outdoor'?'handstand':'pushup'} model={playingModel} venue={id}/>
            <div className="tc-card-copy">
              <small>{location}</small>
              <b>{name} <span>→</span></b>
              <span>{modes.map(m=>exerciseName(m,id)).join(' · ')}</span>
            </div>
          </button>
        })}
      </div>
      <button type="button" className="gear-open" disabled={pending} onClick={()=>setShop('swim')}>
        Simbutiken <span>Utrustning →</span>
      </button>
      <div className="tc-foot"><LegendsFaq/></div>
    </>}
    {center&&quickTurn&&<QuickTurn model={playingModel} initialStroke={initialStroke||player.model.favoriteStroke} level={progressTurnLevel(progress?.now)}
      base={rules} tier={tier} center={center} receipt={result} busy={pending} reset={resetQuick}
      prepare={(turn,limit)=>send({action:'round-start',mode,tier,turn,limit,revision:center.revision})}
      finish={complete} classic={failed=>{resetQuick();setNo3d(failed);setClassicTurn(true);setLimit(0)}}>
      <div className="tc-skill"><b>Vändningar · {score.toLocaleString('sv-SE')} Gainz</b></div>
      <div className="gear-equipped-grid">
        <LoadoutButton item={product(area.id+'-'+tier)} label={equipmentName(area,tier,mode)} disabled={pending||live} onClick={()=>{resetQuick();setShop(area.id)}}/>
        <LoadoutButton item={product(extra)} jammers={avatarCategory(player.model.avatar)==='Herr'} disabled={pending||live} onClick={()=>{resetQuick();setShop(product(extra)?.icon||accessory.key)}}/>
      </div>
    </QuickTurn>}
    {center&&area&&!shop&&!game&&!quick&&<>
      {mode==='turn'&&<div className="tc-details">
        <b>{no3d?'3D är inte tillgängligt just nu. Du kan köra den klassiska vändningen.':'Klassisk · 6 vändningar'}</b>
        <button type="button" disabled={pending} onClick={()=>setClassicTurn(false)}>3D-vändning →</button>
      </div>}
      <div className={'tc-setup'+(room?' tc-venue':lift?' gym-setup':'')}>
      {room&&<div className="tc-room">
        <div><div className="sc-caption">{room.location}</div><h2>{room.name}</h2></div>
        <div className="tc-options" role="group" aria-label="Övning">
          {room.modes.map(m=><button type="button" key={m} aria-pressed={mode===m} disabled={pending}
            onClick={()=>visit(venue,m)}>{exerciseName(m,venue)}</button>)}
        </div>
      </div>}
      {lift&&!room&&<GymCards center={center} model={playingModel} select={id=>choose(area,id)} mode={mode} Canvas={Canvas} history={history} pending={pending}/>}
      <div className="tc-preview">
        <div className="sc-caption">{room?player.nickname:area.name} · {lift&&!room&&player.nickname+' · '}{center.energy} energi</div>
        <h2>{room?exerciseName(mode,venue):lift?rules.title:area.title}</h2>
        <Stage venue={venue} model={playingModel} mode={mode} tier={tier} extra={extra} lift={lift} best={best}/>
        <Skill value={score} mode={mode}/>
        {strength&&<div className="gym-effect">I bassängen · {gymModes[mode].effect}</div>}
        {lift&&!room&&<StrengthProfile center={center} mode={mode} select={id=>choose(area,id)} pending={pending}/>}
      </div>
      <div className="sc-panel tc-kit">
        {pushup?<PushupLoad {...{rules,best,pending,history}} change={setLoadout}/>:lift&&<GymLoad venue={venue} mode={mode} config={config} lift={lift} change={setLoadout} best={best} progress={strength} rules={rules} pending={pending}/>}
        <p>{rules.guide}</p>
        {!lift?.pb&&<div className="tc-info"><b>{tempo(0)}{tempo(0)!==tempo(rules.count-1)&&' → '+tempo(rules.count-1)} % tempo</b>
          {rules.bonus>0?' · Upp till +'+rules.bonus+' % Gainz':' · Grundbelöning'}
          {record>0&&<div>Rekord · {record} / {rules.count*100}</div>}
        </div>}
        {center.energy>0&&!lift?.pb&&<div className="tc-options tc-spend" role="group" aria-label="Energi per omgång">
          {(lift?[0,5]:roundLimits(center.energy)).map(n=>
            <button type="button" key={n} disabled={pending} onClick={()=>setLimit(n)}
              aria-pressed={reward===Math.min(n,center.energy)}>{n?Math.min(n,center.energy)+' energi':'Öva fritt'}</button>)}
        </div>}
        <button type="button" className="sc-primary" disabled={pending} onClick={()=>request('round-start')}>
          {pending?'Förbereder…':lift?.pb?(rules.streak?'Starta PB-serien':(lift.kg>best?'Starta PB-försök':'Öva tre reps')+' · '+gymLoad(mode,lift.kg))+' →':reward?'Spela · '+reward+' energi →':'Spela fritt →'}</button>
        {lift?.pb?<small>Ingen energi, XP eller Gainz. Utrustningen ger ingen hjälp.{!pushup&&' Vikterna gäller bara din avatar.'}</small>:
          !reward&&<small>Du kan slå rekord i fritt spel. Energi och Gainz påverkas inte.</small>}
        {!lift?.pb&&<div className="gear-equipped-grid">
          <LoadoutButton item={product(area.id+'-'+tier)} label={equipmentName(area,tier,mode)} disabled={pending} onClick={()=>setShop(area.id)}/>
          {accessory&&<LoadoutButton item={product(extra)} jammers={avatarCategory(player.model.avatar)==='Herr'} disabled={pending} onClick={()=>setShop(product(extra)?.icon||accessory.key)}/>}
        </div>}
      </div>
    </div></>}
    {live&&!quick&&!pending&&!error&&(academy?
      <AcademyPlay model={playingModel} mode={mode} id={game} center={center} onComplete={complete}/>:
      <Play venue={venue} model={playingModel} mode={mode} tier={tier} extra={extra} onComplete={complete} lift={lift} best={best}/>)}
    {live&&pending&&!quick&&<p role="status">Sparar din omgång…</p>}
    {result?.levelBonus&&<div className="tc-level-bonus" role="status">
      <strong>★ Nivå {result.levelBonus.level}! Bra jobbat, {player.nickname}!</strong>
      {result.levelBonus.coins>0&&<b>+{result.levelBonus.coins} mynt</b>}
      {result.levelBonus.energy>0&&<b>+{result.levelBonus.energy} energi</b>}
    </div>}
    {result?.energy>0 && showProgress && <button type="button" className="lp-reward" disabled={pending} onClick={showProgress}>
      +{gameXp(result.energy).toLocaleString('sv-SE',{maximumFractionDigits:1})} XP · Min utveckling →
    </button>}
    {result&&academy&&!quick&&<AcademyResult mode={mode} result={result} center={center} energy={reward} pending={pending}
      again={()=>request('round-start')} back={leave} showPractice={showPractice}/>}
    {result&&!academy&&!quickTurn&&<div className={'sc-panel tc-result'+(result.gym?.pb&&result.record?' gym-win':'')} role="status">
      <Sprite model={area.id==='strength'?{...player.model,cap:0,goggles:0}:player.model} crop={face}/>
      {result.gym?.pb?<><div className="sc-caption">{result.record?'Nytt personbästa!':'PB-försök · '+exerciseName(mode,venue)}</div>
        <h2>{rules.streak?result.hits+' i rad':gymLoad(mode,result.gym.kg)+' × '+result.hits}</h2></>:<>
      <div className="sc-caption">{result.record?(lift?'Nytt poängrekord!':'Nytt rekord!'):exerciseName(mode,venue)}{lift&&' · '+gymLoad(mode,lift.kg)}</div>
      <h2>{result.energy?'+'+(result.energy+result.bonus)+' Gainz':result.score+' poäng'}</h2>
      <p>{result.hits} av {rules.count} träffar{result.energy>0&&' · '+result.score+' poäng'}</p>
      <p>{result.energy?result.energy+' från träningen'+(result.bonus?' · +'+result.bonus+' från utrustningen':''):result.saved?'Ingen energi använd':'Fritt spel · ingen energi använd'}</p>
      {result.saves>0&&<small>{product(extra)?.name} räddade {result.saves} försök · +{result.saves*50} spelpoäng</small>}
      {result.saved>0&&<small>Du har kvar {result.saved} energi från överhoppade försök.</small>}
      {level(score)>level(score-result.energy-result.bonus)&&<b>Ny nivå i {rules.skill.toLowerCase()}!</b>}
      </>}
      {pushup&&!result.gym&&<button type="button" disabled={pending} onClick={()=>attempt({kg:0,pb:true})}>Testa PB · Armhävningar i rad →</button>}
      {result.gym&&<GymResult venue={venue} result={result} mode={mode} config={config} history={history} best={best} center={center} pending={pending} onAttempt={attempt}/>}
      <Skill value={score} mode={mode}/>
      {areaUp&&<button type="button" className="gear-level-up" disabled={pending}
        onClick={()=>{setResult(null);setGame(null);setShop(area.id)}}>
        {area.name} · nivå {level(areaGainz)}! Se Simbutiken →
      </button>}
      {result.gym?.pb?<button type="button" className="sc-primary" disabled={pending} onClick={()=>{setLoadout(pushup?null:{...lift,pb:false});leave()}}>Till {exerciseName(mode,venue).toLowerCase()} →</button>:
        <button type="button" className="sc-primary" disabled={pending} onClick={()=>request('round-start')}>
          {reward?'Spela igen · '+reward+' energi':'Spela igen fritt'}</button>}
      <button type="button" disabled={pending} onClick={gymStart||directEntry?back:load}>{gymStart?'Till kurvorna':directEntry?'Till '+homeLabel:'Till träningscentret'} →</button>
    </div>}
  </section>
}
