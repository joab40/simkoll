import React, { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { stations, exercises, tiers, equipmentName, level, roundRules, shotPoints, trainingAction } from '../shared/legends-training.js'
import { trainingArtist } from './legends-training-art.js'
import { Sprite, face } from './legends-avatar.jsx'
import './legends-training.css'

function DemoCenter(key) {
  let saved
  try {saved=JSON.parse(localStorage.getItem(key))} catch { /* session only */ }
  const week={
    swim:{target:4,done:2,earned:50}, strength:{target:2,done:1,earned:50}, dryland:{target:2,done:1,earned:50},
  }
  let state=saved?.state||{week:'test',gainz:{rope:50,squat:25,turn:75}},revision=saved?.revision||0
  return body=>{
    const {next,...response}=trainingAction({state,revision,week,points:1000},body,Date.now(),String(revision+1))
    if(next){
      state=next;revision++
      try {localStorage.setItem(key,JSON.stringify({state,revision}))}catch { /* session only */ }
    }
    return response
  }
}

function Canvas({model,mode,tier=0,artist}) {
  const ref=useRef(null)
  useLayoutEffect(()=>{
    const draw=trainingArtist(ref.current,model,mode,tier)
    draw({f:mode==='turn'?.45:.29,effort:mode==='pullup'?.24:0})
    if(artist) artist.current=draw
  },[model,mode,tier,artist])
  return <canvas aria-hidden="true" ref={ref} />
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
function StationCard({area,center,player,onChoose}){
  const row=center.areas[area.id]
  const mode=area.modes[0]
  const gains=area.modes.reduce((sum,key)=>sum+(center.gainz[key]||0),0)
  return <button type="button" className={'tc-card tc-'+area.id} onClick={onChoose}>
    <Canvas mode={mode} model={player.model}/>
    <div className="tc-card-copy">
      <small>{area.name} · {gains} Gainz</small>
      <b>{area.title} <span>→</span></b>
      <div className="tc-details"><span>{row.rest?'Vila / ledigt':row.target?row.done+' av '+row.target+' pass':'Veckomål saknas'}</span>
        <strong>{row.energy?'ϟ '+row.energy+' energi':'Fritt spel'}</strong></div>
      <Meter value={row.earned}/>
      <span>{row.reserve?row.reserve+' energi sparad sedan tidigare':area.modes.map(id=>exercises[id].title).join(' · ')}</span>
    </div>
  </button>
}

function Play({model,mode,tier,onComplete}){
  const [ready,setReady]=useState(false),[step,setStep]=useState(0),[held,setHeld]=useState(false),[feedback,setFeedback]=useState('')
  const clock=useRef(null),artist=useRef(null),needle=useRef(null),input=useRef(null),controls=useRef(null)
  const finish=useRef(onComplete)
  const rules=roundRules(mode,tier)
  useLayoutEffect(()=>{finish.current=onComplete})
  useEffect(()=>{
    const {count,period,target,hold}=roundRules(mode,tier)
    const moves=Array(count).fill(null)
    let id, rep=0, press=null, time=-1400, previous=performance.now(), lastHit=-Infinity, lastShot=0
    const reduced=window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const resume=()=>{previous=performance.now()}
    document.addEventListener('visibilitychange',resume)
    function record(duration){
      if(rep>=count||moves[rep]!==null)return
      const value=Math.min(period,Math.max(0,Math.round(duration)))
      moves[rep]=value
      lastShot=shotPoints(rules,value)
      lastHit=time
      setFeedback(lastShot?'+'+lastShot+' · '+(lastShot>=85?'Perfekt!':'Bra!'):value/period<target?'Lite för tidigt':'Lite för sent')
    }
    function down(){
      if(time<0||press!==null||moves[rep]!==null)return
      if(hold){press=time;setHeld(true)}
      else record(time-rep*period)
    }
    function up(){
      if(press===null)return
      record(time-press)
      press=null;setHeld(false)
    }
    controls.current={down,up}
    function frame(now){
      if(!document.hidden)time+=Math.min(100,Math.max(0,now-previous))
      previous=now
      if(time<0){
        clock.current.style.transform='scaleX('+(-time/1400)+')'
        id=requestAnimationFrame(frame)
        return
      }
      if(!rep && time<120)setReady(true)
      if(time>=(rep+1)*period){
        if(press!==null)up()
        if(++rep===count){controls.current=null;finish.current(moves);return}
        setStep(rep);setFeedback('')
      }
      const elapsed=time-rep*period,f=elapsed/period
      const phase=!hold?f:press!==null?(time-press)/period:(moves[rep]||0)/period
      const effort=phase/target*Math.max(0,press===null?1-(time-lastHit)/400:1)
      clock.current.style.transform='scaleX('+(1-f)+')'
      needle.current.style.left=(100*phase)+'%'
      if(!reduced||elapsed<100)artist.current({i:rep,f:reduced?.5:f,effort:reduced?0:Math.min(1,effort),age:reduced?1:Math.min(1,(time-lastHit)/(period*.35)),hit:lastShot>0,active:true})
      id=requestAnimationFrame(frame)
    }
    input.current.focus({preventScroll:true})
    id=requestAnimationFrame(frame)
    return ()=>{controls.current=null;cancelAnimationFrame(id);document.removeEventListener('visibilitychange',resume)}
  },[tier,mode])
  return <div className="tc-live">
    <div className="tc-details"><strong>{rules.title} · {step+1} / {rules.count}</strong>
      <b role="status">{!ready?'Gör dig redo…':feedback||(rules.hold?(held?'Släpp i grönt':'Håll in direkt'):'Sikta på grönt')}</b></div>
    <div className="tc-round-time" aria-hidden="true"><i ref={clock}/></div>
    <Canvas model={model} mode={mode} tier={tier} artist={artist} />
    <div className="tc-gauge" aria-hidden="true">
      <span style={{left:(rules.target-rules.window)*100+'%',width:rules.window*200+'%'}}/>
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
    <p>{rules.guide}</p>
  </div>
}

export default function TrainingCenter({player,save,demoKey,back,start,guard,onRevoked}){
  const [demo]=useState(()=>save?null:DemoCenter(demoKey+'-training'))
  const [center,setCenter]=useState(null), [limit,setLimit]=useState(100)
  const [area,setArea]=useState(null), [mode,setMode]=useState(null),[tier,setTier]=useState(0)
  const [game,setGame]=useState(null),[result,setResult]=useState(null)
  const [pending,setPending]=useState(false), [error,setError]=useState(null)
  const view=useRef(null),locked=useRef(false)
  const live=game&&!result
  useLayoutEffect(()=>{
    guard.current=()=>!locked.current&&(!live||window.confirm('Avsluta omgången? Du behåller din ospelade energi.'))
    return ()=>{guard.current=null}
  },[live,guard])
  useLayoutEffect(()=>{
    const node=view.current
    if(node.closest('dialog'))node.closest('dialog').scrollTop=0
    else if(node.getBoundingClientRect().top<0)node.scrollIntoView({block:'start'})
  },[area,game,result])

  async function send(body){
    if(locked.current)return
    locked.current=true;setPending(true);setError(null)
    try{
      const data=await (demo||save)(body)
      if(!data.center)throw new Error('Träningscentret kunde inte öppnas.')
      setCenter(data.center)
      if(data.roundId){setGame(data.roundId);setResult(null)}
      if(data.result)setResult(data.result)
    } catch(e) {
      if(e.status===403)onRevoked?.()
      setError({text:e.message||'Kunde inte spara.',body,refresh:e.status===409})
    } finally {locked.current=false;setPending(false)}
  }
  function load(){setGame(null);setResult(null);setArea(null);send({action:'center'})}
  useEffect(()=>{load()},[])
  function leave(){
    if(!guard.current())return
    setError(null)
    if(game){setGame(null);setResult(null)}
    else if(area)setArea(null)
    else back()
  }
  const row=area&&center.areas[area.id]
  const selected=tiers[tier]
  const owned=area&&(!tier||center.owned.includes(area.id+'-'+tier))
  const rules=mode&&roundRules(mode,tier)
  const reward=row&&Math.min(limit,row.energy)
  const record=area&&center.records[mode+'-'+tier]
  const score=area&&center.gainz[mode]||0
  const request=action=>send({action,mode,tier,limit,revision:center.revision})
  return <section className="tc" ref={view} aria-label="Träningscenter">
    <div className="tc-top">
      <button type="button" disabled={pending} onClick={leave}>← {game?'Övning':area?'Träningscenter':'Simhallen'}</button>
      {center&&<Coin value={center.coins}/>}
    </div>
    {error && <div role="alert" className="sc-error">{error.text}
      <button type="button" disabled={pending} onClick={()=>error.refresh?load():send(error.body)}>
        {error.refresh?'Hämta igen':'Försök igen'}
      </button></div>}
    {!center&&!error&&<p role="status">Hämtar din träning…</p>}
    {center&&!area&&<>
      <div className="tc-header">
        <Sprite model={player.model} crop={face}/>
        <div><div className="sc-caption">{player.nickname} · {demo?'Exempelvecka':'Min träning'}</div>
          <h2>Träningscenter</h2></div>
        <button type="button" className="tc-refresh" disabled={pending} onClick={load} aria-label="Uppdatera träning">↻</button>
      </div>
      <div className="tc-areas">{stations.map(s=>
        <StationCard key={s.id} area={s} center={center} player={player} onChoose={()=>{
          if(pending)return
          setArea(s);setMode(s.modes[0]);setLimit(100)
          setTier(tiers.reduce((best,_,i)=>center.owned.includes(s.id+'-'+i)?i:best,0))
        }}/>)}</div>
      <div className="tc-foot"><details><summary>Hur fungerar energi och mynt?</summary>
        <p>Registrerade pass i Min träning fyller upp till 100 energi per område och vecka. Två av fyra pass ger 50 energi. Oanvänd energi sparas.</p>
        <p>Du kan spela fritt även under lediga veckor. Välj upp till 100 energi per omgång. Du får 1 Gainz per använd energi, även när du missar. Hoppar du över ett försök sparas den delen av energin. Vid 100 Gainz går övningen upp en nivå.</p>
        <p>Varje nivåpoäng i Simkoll ger ett spelmynt. Köp påverkar bara spelsaldot. Träningsutrustning gäller för hela området. Pro och Elite ger högre tempo och bonus för träffar.</p>
      </details><button type="button" onClick={start}>Startträning · 25 m →</button></div>
    </>}
    {area&&!game&&<div className="tc-setup">
      <div className="tc-preview">
        <div className="sc-caption">{area.name} · {row.energy} energi</div>
        <h2>{area.title}</h2>
        <Canvas model={player.model} mode={mode} tier={tier}/>
        <Skill value={score} mode={mode}/>
      </div>
      <div className="sc-panel tc-kit">
        {area.modes.length>1&&<div className="tc-options" role="group" aria-label="Övning">{area.modes.map(m=>
          <button type="button" key={m} aria-pressed={mode===m} onClick={()=>setMode(m)} disabled={pending}>{exercises[m].title}</button>)}</div>}
        <p>{rules.guide}</p>
        <div className="sc-caption">{area.id==='dryland'&&mode==='rope'?'Landpaket · Hopprep':area.equipment}</div>
        <div className="tc-options" role="group" aria-label="Utrustning">{tiers.map((t,i)=>
          <button type="button" key={i} aria-pressed={tier===i} disabled={pending} onClick={()=>setTier(i)}>
            {t.label}<small>{!i?'Gratis':center.owned.includes(area.id+'-'+i)?'Din':t.cost+' mynt'}</small>
          </button>)}</div>
        <div className="tc-info"><b>{equipmentName(area,tier,mode)}</b> · {Math.round(selected.speed*100)} % tempo
          <div>{tier?'Upp till +'+selected.bonus+' % Gainz vid full träffsäkerhet.':'Grundtempo och full grundbelöning.'}</div>
          {record>0&&<div>Rekord · {record} / {rules.count*100}</div>}
        </div>
        {!owned&&area.modes.length>1&&<small>Köpet gäller alla övningar här {area.id==='strength'?'i gymmet':'på land'}.</small>}
        {owned&&row.energy>0&&<div className="tc-options tc-spend" role="group" aria-label="Energi per omgång">
          {[0,...(row.energy>25?[25]:[]),100].map(n=>
            <button type="button" key={n} disabled={pending} onClick={()=>setLimit(n)}
              aria-pressed={reward===Math.min(n,row.energy)}>{n?Math.min(n,row.energy)+' energi':'Öva fritt'}</button>)}
        </div>}
        {owned?<button type="button" className="sc-primary" disabled={pending} onClick={()=>request('round-start')}>
          {pending?'Förbereder…':reward?'Spela · '+reward+' energi →':'Spela fritt →'}</button>:
          <button type="button" className="sc-primary" disabled={pending||selected.cost>center.coins}
            onClick={()=>request('gear')}>{selected.cost>center.coins?'Saknar '+(selected.cost-center.coins)+' mynt':'Köp '+selected.label+' · '+selected.cost+' mynt'}</button>}
        {!reward&&<small>Du kan slå rekord i fritt spel. Energi och Gainz påverkas inte.</small>}
      </div>
    </div>}
    {live&&!pending&&!error&&<Play model={player.model} mode={mode} tier={tier} onComplete={moves=>{
      send({action:'round-end',roundId:game,moves,revision:center.revision})
    }}/>}
    {live&&pending&&<p role="status">Sparar din omgång…</p>}
    {result&&<div className="sc-panel tc-result" role="status">
      <Sprite model={player.model} crop={face}/>
      <div className="sc-caption">{result.record?'Nytt rekord!':rules.title}</div>
      <h2>{result.energy?'+'+(result.energy+result.bonus)+' Gainz':result.score+' poäng'}</h2>
      <p>{result.hits} av {rules.count} träffar{result.energy>0&&' · '+result.score+' poäng'}</p>
      <p>{result.energy?result.energy+' från träningen'+(result.bonus?' · +'+result.bonus+' från utrustningen':''):result.saved?'Ingen energi använd':'Fritt spel · ingen energi använd'}</p>
      {result.saved>0&&<small>Du har kvar {result.saved} energi från överhoppade försök.</small>}
      {level(score)>level(score-result.energy-result.bonus)&&<b>Ny nivå i {rules.skill.toLowerCase()}!</b>}
      <Skill value={score} mode={mode}/>
      <button type="button" className="sc-primary" disabled={pending} onClick={()=>request('round-start')}>
        {reward?'Spela igen · '+reward+' energi':'Spela igen fritt'}</button>
      <button type="button" disabled={pending} onClick={load}>Till träningscentret →</button>
    </div>}
  </section>
}
