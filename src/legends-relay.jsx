import { RaceRewards,legMessage } from './legends-race-rewards.jsx'
import QuickStart from './legends-quick-start.jsx'
import { progressStartLevel } from '../shared/legends-entry.js'
import { hairShape } from '../shared/legends-hair.js'
import { hairPalette } from './legends-graphics/nova/materials.js'
import React, { useEffect, useRef, useState } from 'react'
import { gameFabric, lensColor, skin } from './legends-graphics/materials.js'
import { capColor } from './legends-graphics/caps.js'
import { gameDimensions, partScales } from './legends-graphics/proportions.js'
import { usePublished } from './legends-studio-context.js'
import { standardTechnique } from '../shared/legends-technique.js'
import { favoriteStrokes, strokeName } from '../shared/legends-player.js'
import { favoriteRate } from '../shared/legends-special.js'
import { sprint25,trialPace } from '../shared/legends-km-engine.js'
import { defaultEvent, isRelayRecord, legDuration, markerAt, raceRecordKey, relayTarget, relayTime, strokeBonus, strokeForLeg } from './legends-relay.js'
import './legends-relay.css'

const relayPrefix = accountId => accountId ? 'simkoll-legends-relay-' + accountId : null
// The coach cannot reach the swimmer's browser. Discard this swimmer's
// retired records on open, keeping the current career and other accounts.
export function clearOldRelayProgress(accountId, gameId) {
  const prefix = relayPrefix(accountId) + '-'
  try {
    for (let i = localStorage.length - 1; i >= 0; i--) {
      const key = localStorage.key(i)
      if (!key?.startsWith(prefix)) continue
      const suffix = key.slice(prefix.length)
      if (gameId && suffix.startsWith(gameId + '-')) continue
      if (isRelayRecord(suffix)) localStorage.removeItem(key)
    }
  } catch { /* New games use separate keys even if storage is blocked. */ }
}

function readLocal(key) {
  try { return key && localStorage.getItem(key) } catch { return null }
}

export function Pool({ model, leg, progress, moving, stroke, techniques }) {
  const live=usePublished('technique')
  const s={...standardTechnique,...(techniques??live?.value)?.[stroke]}
  const period=(stroke==='breaststroke'?1.16:.82)*100/s.cadence
  const movement={
    '--cycle':period+'s','--kick-delay':s.kickDelay+'s',
    '--entry':(-5+s.entry)+'deg','--catch':(s.rotation*.7)+'deg',
    '--sweep':(s.sweep*.56)+'deg','--heels':(s.heels*.56)+'deg','--kick':(-7*s.legs/100)+'deg',
    '--recovery':.52*100/(stroke==='butterfly'?s.recovery:s.elbow),
    '--first':1-.18*s.kickOne/100,'--second':1-.18*s.kickTwo/100,
  }
  const {height,width}=gameDimensions(model)
  const {arms,hands,thighs,belly}=partScales(model)
  const [dark, mid, trim] = gameFabric(model)
  const [,shorts]=gameFabric(model,'shorts')
  const cut=hairShape(model.hair)
  const light=capColor(model.cap,model.swimClub)??hairPalette(model)[2]
  const tone = skin[model.skin][1]
  return <div className="sl-water" aria-hidden="true">
    <div className="sl-lane" style={{'--swimmer-length':height,'--swimmer-width':width/height}}>
      <div className="sl-freestyle" data-stroke={stroke} ref={progress} style={{left:'0%',...movement}} key={leg}>
        <svg viewBox="0 0 124 78" className={moving ? 'is-swimming' : ''}>
          <path fill="#d2fbff99" d="M92 37 26 19l17 12-36-5 14 9L0 40l23 3L8 55l36-6-18 10 66-16z"/>
          {[1,-1].map(side => <g key={side} transform={'translate(0 39) scale(1 ' + side + ')'}>
            <g className={side===1?'sl-kick':'sl-kick opposite'}>
              <path className="sl-shin" d="M40 4 17 4" stroke={tone} strokeWidth="6" strokeLinecap="round" fill="none"/>
              <path d="M58 4 40 4" stroke={shorts} strokeWidth={9*thighs} strokeLinecap="round"/>
            </g>
            <g className={side===1?'sl-arm':'sl-arm opposite'}>
              <path d="M76 8 Q87 12 96 10 L113 6" stroke={tone} strokeWidth={6*arms} strokeLinecap="round" fill="none"/>
              <ellipse cx="115" cy="6" rx={5*hands} ry={3*hands} fill={tone}/>
            </g>
          </g>)}
          <path d={`M46 34 Q62 ${34-12*(belly-1)} 71 27 Q82 26 83 39 Q82 52 71 51 Q62 ${44+12*(belly-1)} 46 44Z`} fill={dark}/>
          <path d="M55 39 74 31 79 39 74 47Z" fill={mid} stroke={trim} strokeWidth="1.5"/>
          {!model.cap && <>
            {(cut.buns===1||cut.length>0)&&<ellipse cx="79" cy="39" rx={cut.length===2?10:6} ry="5" fill={light}/>}
            {cut.buns===2&&[32,46].map(y=><circle key={y} cx="81" cy={y} r="4" fill={light}/>)}
          </>}
          <circle cx="87" cy="39" r="9" fill={tone}/>
          {stroke === 'backstroke' ? <>
            <path d="M90 31a9 9 0 0 1 0 16z" fill={light}/>
            <path d="M87 33v12" stroke={lensColor[model.goggles]} strokeWidth="4" strokeDasharray="5 2" />
          </> : <>
            <circle cx="89" cy="39" r={!model.cap&&cut.curls?10:8} fill={light} stroke="#062346"/>
            <path d="M91 31 Q88 39 91 47" fill="none" stroke={lensColor[model.goggles]} strokeWidth="3"/>
          </>}
          <path d="M34 22l22 10m-13 22 17-8M6 38l22 1" stroke="#fff" strokeWidth="2" strokeLinecap="round"/>
        </svg>
      </div>
    </div>
  </div>
}

export default function LegendsRelay({ week,initialEvent,partners,ability,guard,session,energy=0,accountId, members, names, portrait, onFinish, saving, initialSprint, showPractice }) {
  const solo = members.length === 1
  const [paid,setPaid]=useState(false)
  const [message,tell]=useState('')
  const [pending,wait]=useState(false)
  const [retry,setRetry]=useState(false)
  useEffect(()=>{
    if(!guard)return
    guard.current=()=>!pending
    return ()=>{guard.current=null}
  },[guard,pending])
  const run=useRef(null)
  const part=solo?'start':'relay'
  const price=session?.rules[part]
  const train=solo?paid&&price&&energy>=price.energy:!!session
  const showReward=result=>{
    run.current=null
    setPaid(false)
    setRetry(false)
    if(result)tell(result.part==='relay'?legMessage(result):result.skipped?'Fri övning · Ingen energi drogs':
      '✓ '+strokeName(result.stroke)+' · +'+(result.gainz+(result.strokeBonus||0))+' Gainz i start · −'+result.energy+' energi'+
      (result.lesson?' · Teknikminne +'+result.lesson.extra.toLocaleString('sv-SE')+' Gainz':''))
  }
  const complete=useRef()
  complete.current=async()=>{
    if(!run.current)return
    wait(true)
    try{
      const data=await session.ask({action:'special-end',...run.current})
      showReward(data.result)
    }catch(error){tell(error.message);setRetry(true)}
    finally{wait(false)}
  }
  const favorite = members[0].favoriteStroke
  const [event,setEvent] = useState(() => initialSprint?.stroke ?? initialEvent ?? defaultEvent(favorite, solo))
  const bonus = strokeBonus(favorite, event, solo)
  const rate=favoriteRate(favorite,strokeForLeg(event,0),session?.rules)
  const timeFor=(leg,marker)=>sprint25(marker,strokeForLeg(event,leg),members[leg],ability,leg===0?bonus:0)
  const baseline=solo&&ability&&trialPace({stroke:event,distance:50,relay:false},25,members[0],ability)
  const target=ability?members.reduce((sum,_,i)=>sum+timeFor(i,.5),0):0
  const finish = useRef(onFinish)
  useEffect(() => { finish.current = onFinish }, [onFinish])
  const prefix = relayPrefix(accountId)
  const [calm,setCalm] = useState(() => initialSprint?.calm ?? (readLocal(prefix && prefix+'-calm') === 'true'))
  const recordKey = raceRecordKey(prefix, solo, event, calm,true)
  const [best,setBest] = useState(() => Number(readLocal(recordKey)))
  const [phase,setPhase] = useState('ready')
  const [classic,setClassic]=useState(false)
  const quick=solo&&!classic
  const [times,setTimes] = useState([])
  const [record,setRecord] = useState(false)
  const pointer = useRef(null)
  const progress = useRef(null)
  const position = useRef(0)
  const swimming = phase === 'swim'
  const done = phase === 'done'
  const playing = swimming || phase === 'aim'
  const locked = playing || phase==='quick' || saving || pending
  const leg = Math.max(0, times.length - (swimming || done ? 1 : 0))
  const total = times.reduce((a,b) => a+b,0)
  const name = names[leg]
  const split = times[leg]

  function finishSprint(marker,angle){
    const attempt={id:run.current?.roundId||crypto.randomUUID(),marker,stroke:event,calm,clock:2}
    if(angle!=null)attempt.angle=angle
    if(run.current)attempt.training=true
    Promise.resolve(finish.current?.('start',attempt)).then(showReward)
  }
  function finishRace(value){
    if (!best || value < best) {
      setBest(value); setRecord(true)
      try { if (recordKey) localStorage.setItem(recordKey,String(value)) } catch { /* Session best only. */ }
    }
    setPhase('done')
  }
  useEffect(() => {
    if (!playing) return
    let frame
    const start = performance.now()
    const draw = now => {
      const elapsed = Math.max(0,now-start)
      if (swimming) {
        const distance = Math.min(1,elapsed / (legDuration * split / (relayTarget / 4)))
        progress.current.style.left = distance * 100 + '%'
        if (distance === 1) {
          if (leg < members.length - 1) {
            position.current=0
            pointer.current.style.left='0%'
            setPhase('aim')
          } else {
            finishRace(total)
            if(solo)finishSprint(position.current)
            else Promise.resolve(finish.current?.('relay')).then(()=>complete.current())
          }
          return
        }
      } else {
        position.current=markerAt(elapsed,leg,calm)
        pointer.current.style.left=position.current*100+'%'
      }
      frame=requestAnimationFrame(draw)
    }
    frame=requestAnimationFrame(draw)
    return () => cancelAnimationFrame(frame)
  }, [phase,playing,swimming,leg,calm,best,total,recordKey,split,members.length,solo,event])

  function changeRace(nextEvent, nextCalm) {
    if (locked) return
    setEvent(nextEvent)
    setCalm(nextCalm)
    setPhase('ready'); setRecord(false); setTimes([]); tell(''); setPaid(false)
    if(pointer.current)pointer.current.style.left='0%'
    setBest(Number(readLocal(raceRecordKey(prefix, solo, nextEvent, nextCalm,true))))
    if (calm !== nextCalm && prefix) {
      try { localStorage.setItem(prefix+'-calm',String(nextCalm)) } catch { /* Session only. */ }
    }
  }

  async function prepare(){
    if(locked)return false
    tell('')
    setRetry(false)
    run.current=null
    if(train){
      wait(true)
      try{
        await session.ask({action:'center'})
        const data=await session.ask({action:'special-start',part,sprint:solo,stroke:strokeForLeg(event,0),...(solo&&{price})})
        run.current={roundId:data.roundId,moves:[]}
      }catch(error){tell(error.message);return false}
      finally{wait(false)}
    }
    setTimes([]);setRecord(false)
    setPhase(quick?'quick':'aim')
    return true
  }
  async function act() {
    if (swimming || saving || pending) return
    if (phase === 'aim') {
      if(run.current)run.current.moves.push(Math.round(position.current*1000))
      setTimes([...times,timeFor(leg,position.current)])
      setPhase('swim')
    } else if(await prepare()){
      position.current=0
      pointer.current.style.left='0%'
    }
  }

  return <section className={quick?'sl-relay sl-sprint':'sl-relay'} aria-label={solo ? "Startträning" : "Lagkapp"}>
    <div className="sl-relay-top">
      <div><small>SWIM LEGENDS · TEST</small><h2>{solo ? "Startträning · 25 m" : "Övningslopp · 4 × 25 m"}</h2></div>
      <div><small>{quick?'Beräknad tid':solo ? 'Din tid' : 'Lagets tid'}</small><strong>{quick&&!done?'–':relayTime(total)}</strong></div>
    </div>
    <div className="sl-race-event">
      <label>{solo ? 'Simsätt' : 'Gren'}
        <select aria-label={solo ? 'Simsätt' : 'Gren'} value={event} disabled={locked} onChange={e => changeRace(e.target.value, calm)}>
          {favoriteStrokes.filter(id => !solo || id !== 'medley').map(id =>
            <option key={id} value={id}>{strokeName(id)}{favorite === id ? ' ★' : ''}</option>)}
        </select>
      </label>
      {solo&&<div className="qs-switch" role="group" aria-label="Startläge">
        {['3D-start','Klassisk'].map((label,i)=><button type="button" key={label} aria-pressed={classic===!!i}
          disabled={locked} onClick={()=>{if(classic!==!!i){changeRace(event,calm);setClassic(!!i)}}}>{label}</button>)}
      </div>}
      {!quick&&bonus > 0 && <strong>★ Din bonus · −{relayTime(bonus)}</strong>}
    </div>
    {!solo&&!playing&&!saving&&!pending&&!retry&&partners?.(event,()=>changeRace(event,calm))}
    {quick?<QuickStart key={event+calm} model={members[0]} name={name} stroke={event} calm={calm}
      bonus={bonus} skill={(ability?.scores?.find(s=>s.id==='start')?.value??0)/100} level={progressStartLevel(ability)}
      prepare={prepare} busy={saving||pending} record={record}
      abort={()=>{run.current=null;setPhase('ready')}}
      fallback={()=>{run.current=null;setPhase('ready');setTimes([]);setClassic(true);tell('3D är inte tillgängligt just nu. Du kan köra den klassiska starten här.')}}
      finish={({marker,angle})=>{
        const value=timeFor(0,marker)
        setTimes([value]);finishRace(value);finishSprint(marker,angle)
      }}/>:<>
    <div className={solo ? 'sl-splits solo' : 'sl-splits'}>
      {members.map((model,i)=><div key={i} aria-current={i===leg && !done}>
        {portrait(model)}<b title={names[i]}>{names[i]}</b>
        {event === 'medley' && <small>{strokeName(strokeForLeg(event,i))}</small>}
        <span>{times[i] ? relayTime(times[i]) : solo ? '25 m' : (i+1) + ' / ' + members.length}</span>
        {!solo&&times[i]>0&&<small>{i===members.length-1?'Mål':'Växling'} · {relayTime(times.slice(0,i+1).reduce((a,b)=>a+b,0))}</small>}
      </div>)}
    </div>
    <Pool model={members[leg]} stroke={strokeForLeg(event,leg)} leg={leg} progress={progress} moving={swimming}/>
    <div className="sl-timing" aria-hidden="true"><i ref={pointer}/></div>
    <p role="status">{done ? (record ? (solo ? 'Nytt lokalt träningsbästa! ' : 'Nytt personbästa! ') : '') + (total<=target+10*members.length ? 'Snygg tajming!' : 'Sikta närmare mitten nästa gång.')
      : swimming ? (split <= timeFor(leg,.5)+5 ? 'Perfekt!' : split <= timeFor(leg,.5)+35 ? 'Bra!' : 'Sikta närmare mitten.') + ' ' + name + ' · ' + relayTime(split)
      : phase==='ready' ? (solo ? 'Starta övningen. Tryck sedan när markören är mitt i det gröna fältet.' : 'Tajma starten och tre växlingar. Sikta mitt i det gröna fältet.')
      : 'Tryck när markören är mitt i det gröna fältet.'}</p>
    </>}
    {!solo?<RaceRewards kind="relay" week={week}/>:price&&<label className="spec-price">
      <input type="checkbox" checked={!!train} disabled={locked||energy<price.energy} onChange={e=>setPaid(e.target.checked)}/>
      <span>Träna start · {strokeName(strokeForLeg(event,0))}{rate>0&&' · ★ +'+rate.toLocaleString('sv-SE')+' % i simsättet'}<small>{price.energy} energi för +{price.gainz} Gainz och +{(price.gainz*.6).toLocaleString('sv-SE')} XP · Saldo {energy}. Öva utan energi genom att lämna rutan tom.</small></span>
    </label>}
    {!quick&&<button type="button" className="sl-race-button" onClick={act} disabled={saving||pending} aria-disabled={swimming}>
      {done ? 'Spela igen ↻' : swimming ? name + ' simmar…' : phase==='ready' ? (solo ? 'Starta övning →' : 'Starta lagkapp →') : (leg ? 'Växla till ' : 'Starta med ') + name}
    </button>}
    {message&&<p role="status">{message} {retry&&<button type="button" disabled={pending} onClick={()=>complete.current()}>Försök spara igen</button>}</p>}
    <div className="sl-race-foot"><span>{solo ? 'Bäst här' : 'Mitt rekord'} · {best ? relayTime(best) : '–'}</span>
      <span>{ability?'Perfekt tajming · '+relayTime(target):'Hämtar din simfart…'}</span>
      <label><input type="checkbox" checked={calm} disabled={locked} onChange={e=>changeRace(event, e.target.checked)}/>Lugnare tempo</label>
    </div>
    {baseline&&<details className="sl-pace">
      <summary>Så hänger 25 och 50 m ihop</summary>
      <div><span>50 m {strokeName(event).toLowerCase()}</span><strong>{relayTime(baseline.total)}</strong></div>
      <div><span>Första längden</span><strong>{relayTime(baseline.times[0])}</strong></div>
      <div><span>25 m med perfekt tajming</span><strong>{relayTime(target)}</strong></div>
      <small>Exemplet räknar med din tävlingsdräkt och en normal start och vändning i kortbana. På 25 m kan du ge allt direkt. En eventuell favoritbonus ingår redan.</small>
    </details>}
    <small>{!solo&&'Övningslaget simmar på din nivå. '}Speltiderna är simulerade. Ditt bästa gäller valt simsätt och tempo i den här webbläsaren.</small>
    {solo && done && showPractice && <button type="button" disabled={saving}
      onClick={()=>showPractice({metric:'sprint',stroke:event,calm})}>Min resultatutveckling →</button>}
  </section>
}
