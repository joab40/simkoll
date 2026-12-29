import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { strokeName, wearOutfit } from '../shared/legends-player.js'
import { kmTime } from '../shared/legends-km-engine.js'
import { trialScore } from '../shared/legends-trials.js'
import { usePublished } from './legends-studio-context.js'
import { sampleWorkout, workoutFrame } from '../shared/swim-workout.js'
import { buildScene } from './legends-arena/scene.js'
import { mountViewport } from './legends-arena/viewport.js'
import { matchingEvent, poolReplay, watchTrial } from './legends-arena/workout.js'
import TrialArena from './legends-trial-arena.jsx'
import './legends-trials.css'
import './legends-swim-replay.css'

const label = stroke => strokeName(stroke) || (stroke==='drill'?'Teknik':stroke==='mixed'?'Blandat':'Okänt simsätt')
const duration = value => kmTime(value)+(value<6000?' s':'')
const clock = value => {
  const secs = Math.floor(value/100)
  return Math.floor(secs/60)+':'+String(secs%60).padStart(2,'0')
}

function Pool({person,workout,frame,camera,techniques}) {
  const canvas=useRef(null), engine=useRef(null)
  const [unavailable,fail]=useState(false)
  const [attempt,retry]=useState(0)
  useLayoutEffect(()=>{
    const node=canvas.current
    const {race,select}=poolReplay(person,workout.pool,workout.sets[0],techniques)
    const viewport=mountViewport(node,draw=>buildScene(node,draw,race,[]),()=>fail(true))
    let previous=0
    engine.current=(set,seconds,view)=>{
      select(set)
      const now=performance.now()
      viewport.render(seconds,view,Math.min(120,now-previous))
      previous=now
    }
    return ()=>{engine.current=null;viewport.dispose()}
  },[person,workout,techniques,attempt])
  useLayoutEffect(()=>{
    engine.current?.(frame.set,frame.seconds,camera)
  },[frame,camera,person,workout,techniques,attempt])
  return <>
    <canvas key={attempt} ref={canvas} aria-label="Simulerad återspelning i 3D" hidden={unavailable}/>
    {unavailable && <div className="wr-flat">
      <span>Visar passet utan 3D</span>
      <progress value={frame.meters} max={workout.distance}/>
      <button type="button" onClick={()=>{fail(false);retry(n=>n+1)}}>Försök med 3D igen</button>
    </div>}
  </>
}

function Challenge({round,person,leave}) {
  const [result,finish]=useState(null)
  const ghost=round.ghost.total
  const gap=result?.total-ghost
  return <section className="wr-duel">
    <p className="pb-eyebrow">Mot spöksimmaren · Fri träning</p>
    {!result ? <TrialArena attempt={round} person={person} ghostLabel="Spöksimmaren" leave={leave}
      complete={({moves,simulate})=>finish(simulate?round.base:trialScore(round,moves))}/> : <>
      <h2>{gap===0?'Samma tid!':duration(Math.abs(gap))+' '+(gap<0?'före':'efter')+' spöksimmaren'}</h2>
      <p role="status">Din avatar {kmTime(result.total)} · Spöksimmaren {kmTime(ghost)}</p>
      <div className="pb-actions">
        <button type="button" className="sc-primary" onClick={()=>finish(null)}>Revansch</button>
        <button type="button" onClick={leave}>Till passet</button>
      </div>
    </>}
    <p>Spöket följer längdtiderna. Starter och vändningar är simulerade. Försöket är gratis och sparas inte som PB.</p>
  </section>
}

function Playback({workout,example,person,progress,techniques}) {
  const {pool,total,active,distance,sets,lengths,estimated}=workout
  const [time,seek]=useState(0)
  const [running,play]=useState(false)
  const [speed,pace]=useState(1)
  const [camera,view]=useState('under')
  const [round,challenge]=useState(null)
  const end=time>=total
  const frame=workoutFrame(workout,time)
  const {index,length,set,rest,meters}=frame
  const event=useMemo(()=>!estimated&&matchingEvent(pool,set),[pool,set,estimated])
  useEffect(()=>{
    if(!running||end)return
    let token,previous=performance.now()
    const tick=now=>{
      const step=Math.max(0,now-previous)*speed/10
      previous=now
      seek(t=>Math.min(total,t+step))
      token=requestAnimationFrame(tick)
    }
    const hide=()=>{if(document.hidden)play(false)}
    document.addEventListener('visibilitychange',hide)
    token=requestAnimationFrame(tick)
    return ()=>{cancelAnimationFrame(token);document.removeEventListener('visibilitychange',hide)}
  },[running,speed,end,total])
  function jump(next){play(false);seek(next)}
  if(round)return <Challenge round={round} person={person} leave={()=>challenge(null)}/>
  return <>
    <div className="wr-summary">
      <div><small>{example?'Exempelpass':'Ditt pass'} · {pool} m bana</small><strong>{distance.toLocaleString('sv-SE')} m</strong></div>
      <div><small>{estimated?'Passtid':'Simtid'}</small><strong>{clock(active)}</strong></div>
      <div><small>Vila</small><strong>{estimated?'–':clock(total-active)}</strong></div>
      <div><small>Tempo / 100 m</small><strong>{clock(Math.round(active*100/distance))}</strong></div>
    </div>
    <div className="wr-layout">
      <div className="wr-player">
        <div className="wr-pool">
          <Pool {...{person,workout,frame,camera,techniques}}/>
          <div className="wr-overlay"><b>{end?'Klart':rest?'Vila · '+clock(rest):label(length.stroke)}</b>
            <b>{meters} m</b></div>
        </div>
        <div className="pb-between wr-position">
          <span>Längd {index+1} av {lengths.length} · {duration(length.duration)}
            {length.count!=null?' · '+length.count+' tag':''}</span>
          <strong>{clock(time)} / {clock(total)}</strong>
        </div>
        <input aria-label="Spola i passet" type="range" min="0" max={total} step="1" value={Math.round(time)}
          aria-valuetext={clock(time)+' av '+clock(total)} onChange={e=>jump(Number(e.target.value))}/>
        <div className="wr-controls">
          <button type="button" className="sc-primary" onClick={()=>{
            if(end)seek(0)
            play(end||!running)
          }}>{end?'Spela igen':running?'Paus':'Spela'}</button>
          <select aria-label="Hastighet" value={speed} onChange={e=>pace(Number(e.target.value))}>
            {[.5,1,2,4,8,16].map(n=><option key={n} value={n}>{String(n).replace('.',',')}×</option>)}
          </select>
          <button type="button" onClick={()=>view(camera==='under'?'surface':'under')}>
            {camera==='under'?'Över ytan':'Under ytan'}
          </button>
        </div>
        <div className="wr-note">{estimated?'Simulerad snittfart med valt simsätt. Alla längder har beräknade tider.':
          <>Tiderna styr farten. Tekniken är simulerad{!length.stroke||length.stroke==='drill'?' med frisim som exempel':''}. Distansen mellan väggarna är uppskattad.</>}</div>
      </div>
      <div className="wr-sets">
        <div className="pb-between"><h3>{estimated?'Simulerat pass':'Intervaller'}</h3>{!estimated&&<span>{sets.length} st</span>}</div>
        <div className="wr-list">
          {sets.map((part,i)=><button type="button" key={part.start} aria-pressed={part===set} onClick={()=>jump(part.start)}>
            <span>{i+1}</span><span>{part.distance} m · {label(part.stroke)}
              <small>{part.times.length} × {pool} m{part.rest?' · '+clock(part.rest)+' vila':''}</small>
            </span><b>{kmTime(part.total)}</b>
          </button>)}
        </div>
        <div className="wr-laps" role="group" aria-label="Hoppa till längd">
          {set.times.map((time,i)=><button type="button" key={i} aria-pressed={set.first+i===index}
            aria-label={'Längd '+(set.first+i+1)+' · '+label(set.strokes[i])+' · '+duration(time)}
            onClick={()=>jump(lengths[set.first+i].start)}>{(i+1)*pool} m<small>{kmTime(time)}</small></button>)}
        </div>
        {estimated?<p className="wr-note">Jaga tiden kräver uppmätta längdtider.</p>:event && progress.now ? <button type="button" className="wr-chase" onClick={()=>{
          play(false)
          challenge(watchTrial(event,pool,set,person.model,progress.now,techniques))
        }}>Jaga tiden · {kmTime(set.total)} →</button> :
          <p className="wr-note">{event?(progress.error||'Hämtar avatarens nivå…'):'Välj en intervall som motsvarar en gren i Testlopp för att tävla mot tiden.'}</p>}
      </div>
    </div>
  </>
}

export default function SwimReplay({player,progress,back,imported}) {
  const [sample]=useState(sampleWorkout)
  const [workout,show]=useState(imported??sample)
  const [busy,wait]=useState(false)
  const [error,warn]=useState('')
  const file=useRef(null),worker=useRef(null)
  const techniques=usePublished('technique')?.value
  const person=useMemo(()=>({nickname:player.nickname,model:wearOutfit(player.model,1),
    build:progress.display?.build,growth:progress.display?.growth}),[player,progress.display])
  useEffect(()=>()=>worker.current?.terminate(),[])
  function open(input) {
    const picked=input.files[0]
    input.value=''
    if(!picked)return
    warn('');wait(true)
    const done=()=>{
      worker.current?.terminate()
      worker.current=null
      wait(false)
    }
    const fail=()=>{done();warn('Filen kunde inte öppnas. Prova att ladda om sidan.')}
    try {
      const job=new Worker(new URL('./swim-file.worker.js',import.meta.url),{type:'module'})
      worker.current=job
      job.onmessage=({data})=>{
        done()
        if(data.workout)show(previous=>({...data.workout,id:(previous.id??0)+1}))
        else warn(data.error)
      }
      job.onerror=fail
      job.postMessage(picked)
    } catch {fail()}
  }
  return <div className="pb-room wr-room">
    <div className="pb-between">
      <button type="button" onClick={back}>← Simhallen</button>
      <span className="pb-eyebrow">Swim Legends · Test</span>
    </div>
    <div className="pb-between wr-head">
      <div><h2>Passreplay 3D</h2><p>{workout===sample?'Prova ett exempel eller öppna ditt eget bassängpass.':workout===imported?[imported.estimated?'Apple Hälsa · Simulerad snittfart':'Garmin Connect',imported.date,'Tillfällig visning'].filter(Boolean).join(' · '):'Filens innehåll finns bara här tills du lämnar vyn.'}</p></div>
      <div className="pb-actions">
        {workout!==sample && <button type="button" disabled={busy} onClick={()=>{show(sample);warn('')}}>Stäng pass</button>}
        <input hidden ref={file} type="file" accept=".fit,.zip" aria-label="Välj simpass" onChange={e=>open(e.target)}/>
        <button type="button" disabled={busy} onClick={()=>file.current.click()}>{busy?'Läser fil…':'Öppna FIT eller zip'}</button>
      </div>
    </div>
    {error&&<p role="alert">{error}</p>}
    <details className="wr-help">
      <summary>Hur hämtar jag ett pass från Garmin Connect?</summary>
      <p>Synka klockan. Logga in på Garmin Connect i en webbläsare på datorn. Välj Aktiviteter → Alla aktiviteter → simpasset → kugghjulet → Exportera original.</p>
      <p>Välj en FIT-fil eller en zip med ett pass på 25 eller 50 m bana, högst 5 MB. Filer du öppnar här läses bara i webbläsaren. Passet ger ingen energi eller närvaro.</p>
    </details>
    <Playback key={workout===sample?'example':workout.id??0} {...{workout,person,progress,techniques}} example={workout===sample}/>
  </div>
}
