import ModuleHelp from './module-help.jsx'
import React, { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { detectJump, jumpMeasurement } from './jump-measure.js'
import { jumpCue, sampleJump } from './jump-video.js'
import JumpAI, { Frame } from './jump-ai.jsx'
import './simkoll-jump.css'

const cm = value => value.toFixed(1).replace('.', ',')
const icons = {
  camera: <><rect x="2" y="6" width="14" height="12" rx="3"/><path d="m16 10 6-4v12l-6-4"/></>,
  film: <><rect x="3" y="3" width="18" height="18" rx="4"/><path d="m10 8 6 4-6 4z"/></>,
  lock: <><rect x="5" y="10" width="14" height="11" rx="3"/><path d="M8 10V7a4 4 0 0 1 8 0v3m-4 5v2"/></>,
  close: <path d="m6 6 12 12M6 18 18 6"/>,
}
function Icon({name}) {
  return <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"
    strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{icons[name]}</svg>
}

function JumpGraphic() {
  return <svg className="jump-art" aria-hidden="true" viewBox="0 0 190 190" fill="none">
    <g stroke="#85efe0" opacity=".23">
      {[40,63,86].map(r=><circle key={r} cx="106" cy="99" r={r}/>)}
      {Array.from({length:16},(_,i)=><path key={i} d={`M167 ${22+i*10}h${i%5 ? 7 : 14}`}/>)}
    </g>
    <ellipse cx="104" cy="171" rx="39" ry="5" fill="#73e8ce" opacity=".18"/>
    <path d="M141 157V47m-6 6 6-7 6 7m-12 98 6 7 6-7" stroke="#cff460" strokeWidth="2"/>
    <g strokeLinecap="round" strokeLinejoin="round">
      <path d="M81 134v18m18-6v15m17-35v23" stroke="#6be3d3" strokeWidth="3" opacity=".65"/>
      <path d="M97 91 85 115l-2 17 7 3M103 89l11 22-4 27 8 2" stroke="#ebfffc" strokeWidth="9"/>
      <path d="m96 86-7 20m14-20 8 18" stroke="#65d9c9" strokeWidth="13"/>
      <path d="M95 56 77 43 70 21m34 34 14-18 2-23" stroke="#ecfffd" strokeWidth="7"/>
      <path d="M85 52Q99 46 112 52l-4 34H89z" fill="#cdf463"/>
      <circle cx="98" cy="36" r="10" fill="#ecfffd"/>
      <path d="M89 33q4-14 17-3" stroke="#cdf463" strokeWidth="5"/>
    </g>
  </svg>
}

function Review({frames, onSave, onRetry, ai}) {
  const readout = useRef(null)
  const [marks,setMarks] = useState(()=>detectJump(frames) || [null,null])
  const [adjusted,setAdjusted] = useState(false)
  const [analyzing,setAnalyzing] = useState(false)
  const [previous,setPrevious] = useState(null)
  const [active,setActive] = useState(0)
  const [index,setIndex] = useState(marks[0] ?? 0)
  const [floor,setFloor] = useState(.76)
  const [guide,setGuide] = useState(false)
  const last = frames.length - 1
  const duration = frames[last].time - frames[0].time
  const fps = Math.round(last / duration)
  const result = jumpMeasurement(frames,...marks)
  const labels = ['Första bilden i luften','Första markkontakt']
  const seconds = i => (frames[i].time-frames[0].time).toFixed(3).replace('.',',') + ' s'
  function select(which) {
    setActive(which)
    setIndex(marks[which] ?? (which && marks[0] != null ? Math.min(last,marks[0]+Math.round(fps*.45)) : index))
  }
  function mark() {
    setPrevious(null)
    setAdjusted(true)
    const next = [...marks]
    next[active] = index
    setMarks(next)
    if (!active && !next[1]) {
      setActive(1)
      setIndex(Math.min(last,index+Math.round(fps*.45)))
    }
  }
  function find() {
    const found = detectJump(frames, floor)
    setMarks(found || [null,null])
    setIndex(found?.[0] ?? 0)
    setActive(0)
    setPrevious(null)
    setAdjusted(false)
    setGuide(false)
  }
  const dirty = index !== marks[active]
  return <>
    <div ref={readout} className="jump-readout" aria-live="polite">
      {result ? <><div><span>Uppskattad hopphöjd</span><strong>{cm(result.cm)} cm</strong></div>
        <div><span>Flygtid</span><b>{result.ms} ms</b></div></> :
        <p>{marks.every(m=>m!==null) ? 'Kontrollera ordningen och tiden mellan markeringarna. Vid bildbortfall behöver du filma igen.' :
          'Markera första bilden med båda fötterna i luften och första bilden där en fot nuddar golvet.'}</p>}
    </div>
    <div className="jump-frame" style={{'--ratio':frames[0].image.width/frames[0].image.height}}>
      <Frame frame={frames[guide ? 0 : index]}/>
      {guide && <i style={{top:(floor*100)+'%'}}/>}
    </div>
    {guide ? <>
      <label>Placera linjen precis under fötterna i startbilden
        <input type="range" min="20" max="92" value={Math.round(floor*100)} onChange={e=>setFloor(+e.target.value/100)}/>
      </label>
      <button className="jump-go" onClick={find}>Sök hopp igen</button>
      <button onClick={()=>setGuide(false)}>Avbryt</button>
    </> : <>
      <fieldset className="jump-adjust" disabled={analyzing}>
      <div className="jump-pair">{labels.map((label,i)=><button key={label} aria-pressed={active===i} onClick={()=>select(i)}>
        {label}<b>{marks[i] == null ? 'Välj bild' : seconds(marks[i])}</b>
      </button>)}</div>
      <div className="jump-scrub">
        <button aria-label="En bild bakåt" disabled={!index} onClick={()=>setIndex(index-1)}>−</button>
        <label>{seconds(index)} · Bild {index+1} av {frames.length}
          <input type="range" min="0" max={last} value={index} aria-label="Välj bild" onChange={e=>setIndex(+e.target.value)}/>
        </label>
        <button aria-label="En bild framåt" disabled={index===last} onClick={()=>setIndex(index+1)}>+</button>
      </div>
      {dirty && <button className="jump-go" disabled={index===0 || (active===1 && index<=marks[0])} onClick={mark}>
        {active ? 'Markera landning' : 'Markera frånskjut'}</button>}
      {result && !dirty && <button className="jump-go" onClick={()=>onSave({...result,fps})}>Spara i testet</button>}
      {previous && <button onClick={()=>{
        setMarks(previous.marks); setIndex(previous.index); setActive(previous.active); setPrevious(null)
      }}>Ångra AI-förslag</button>}
      </fieldset>
      {ai.enabled && <JumpAI onBusy={setAnalyzing} canReviewImages={Boolean(result && !dirty && !previous)} {...ai}
        measurement={result} onManual={()=>{
          select(marks[0]!=null && marks[1]==null ? 1 : 0)
          readout.current?.scrollIntoView({block:'start'})
        }}
        frames={frames} marks={marks} floor={floor} onApply={proposal=>{
          setPrevious({marks,index,active}); setMarks(proposal); setIndex(proposal[0]); setActive(0)
          readout.current?.scrollIntoView({block:'start'})
        }}/>}
      <p className="jump-note">{previous ? 'AI-förslag. Kontrollera båda bilderna.' : adjusted ? 'Manuell markering.' : result ? 'Automatiskt förslag. Kontrollera båda bilderna.' : 'Inga bilder markerade ännu.'} {fps} analyserade bilder/s.
        {result && ' En bilds skillnad motsvarar cirka '+cm(result.frameEffect)+' cm.'}</p>
      <div className="jump-pair"><button disabled={analyzing} onClick={()=>setGuide(true)}>Flytta golvlinjen</button><button disabled={analyzing} onClick={onRetry}>Gör om</button></div>
    </>}
  </>
}

function Capture({name,source,onClose,onSave,ai}) {
  const dialog = useRef(null), video = useRef(null)
  const controller = useRef(null)
  const [phase,setPhase] = useState('opening')
  const [ratio,setRatio] = useState(4/3)
  const [frames,setFrames] = useState(null)
  const [prompt,setPrompt] = useState('')
  const [error,setError] = useState('')
  const live = !source
  function stop(player = video.current) {
    controller.current?.abort()
    if (!player) return
    player.srcObject?.getTracks().forEach(track=>track.stop())
    player.srcObject = null
    player.pause()
    player.removeAttribute('src')
    player.load()
  }
  async function measure() {
    const signal = controller.current.signal
    try {
      setPhase('recording')
      setPrompt(live ? 'Startar kameran…' : 'Läser filmen…')
      const images = await sampleJump(video.current,live,signal,(elapsed,limit)=>{
        setPrompt(live ? jumpCue(elapsed) : 'Läser filmen · '+Math.floor(100*elapsed/limit)+' %')
      })
      if (signal.aborted) return
      stop()
      setFrames(images)
      setPhase('review')
      dialog.current.scrollTop = 0
    } catch (e) {
      if (!signal.aborted) { stop(); setError(e.message) }
    }
  }
  useEffect(()=>{
    const modal = dialog.current, player = video.current
    modal.showModal()
    const abort = new AbortController()
    controller.current = abort
    const url = source && URL.createObjectURL(source)
    const fail = message => {
      if (abort.signal.aborted) return
      stop()
      setError(message)
    }
    const hide = () => {
      if (document.hidden) fail('Kameran pausades när du lämnade Simkoll. Öppna testet igen.')
    }
    document.addEventListener('visibilitychange',hide)
    player.onresize = () => { if (player.videoHeight) setRatio(player.videoWidth / player.videoHeight) }
    player.onloadedmetadata = () => {
      if (abort.signal.aborted) return
      setRatio(player.videoWidth / player.videoHeight || 4/3)
      if (live) setPhase('ready')
      else if (!Number.isFinite(player.duration) || player.duration > 8.05) fail('Välj ett klipp på högst 8 sekunder i normal hastighet. Korta gärna ned filmen i Bilder.')
      else measure()
    }
    player.onerror = () => fail('Filmen kunde inte öppnas. Prova en annan film eller använd kameran.')
    async function open() {
      if (url) { player.src=url; return }
      try {
        const stream = await navigator.mediaDevices.getUserMedia({video:{
          facingMode:{ideal:'environment'}, width:{ideal:1280}, height:{ideal:720}, frameRate:{ideal:60,max:60},
        },audio:false})
        if (abort.signal.aborted) { stream.getTracks().forEach(track=>track.stop()); return }
        player.srcObject = stream
        await player.play()
      } catch {
        fail('Kunde inte öppna kameran. Tillåt kamera i Safari eller välj en film från Bilder.')
      }
    }
    open()
    return () => {
      document.removeEventListener('visibilitychange',hide)
      player.onresize = player.onloadedmetadata = player.onerror = null
      stop(player)
      if (url) URL.revokeObjectURL(url)
      modal.close()
    }
  },[source])
  return createPortal(<dialog className="jump-window" ref={dialog} onCancel={onClose} aria-label="Simkoll Jump">
    <div className="jump-inner">
      <header><div><small>SIMKOLL JUMP</small><b>{name}</b></div>
        <button aria-label="Stäng testet" onClick={onClose}><Icon name="close"/></button></header>
      {error ? <><p role="alert">{error}</p><button onClick={onClose}>Tillbaka</button></> :
        phase==='review' ? <Review ai={ai} frames={frames} onSave={onSave} onRetry={onClose}/> :
        <>
          <div className="jump-live" style={{'--ratio':ratio}}>
            <video ref={video} autoPlay={live} playsInline muted preload="auto" disablePictureInPicture/>
            {live && <i/>}
          </div>
          {phase==='ready' ? <>
            <p>Placera båda fötterna precis ovanför linjen. Håll mobilen stilla. Efter nedräkningen har du tre sekunder på dig att hoppa en gång.</p>
            <button className="jump-go" onClick={measure}>Starta mätning</button>
          </> : <strong className="jump-prompt" aria-live="polite">{prompt || (live ? 'Öppnar kameran…' : 'Öppnar filmen…')}</strong>}
        </>}
    </div>
  </dialog>,document.body)
}

export default function SimkollJump({profiles,code,aiEnabled}) {
  const [person,setPerson] = useState('')
  const [attempts,setAttempts] = useState([])
  const [capture,setCapture] = useState(null)
  const picker = useRef(null)
  const swimmer = profiles.find(p=>p.id===person)
  const name = swimmer?.displayName || 'Snabbtest'
  const ai = {enabled:aiEnabled && Boolean(code),code,profileId:person || null,approved:!person || swimmer?.aiAnalysisStatus==='approved'}
  const jumps = attempts.filter(item=>item.person===person)
  const best = Math.max(...jumps.map(j=>j.cm))
  const roster = profiles.filter(p=>p.displayName).sort((a,b)=>a.displayName.localeCompare(b.displayName,'sv'))
  function save(result) {
    setAttempts(previous=>[...previous,{...result,person}])
    setCapture(null)
  }
  return <section className="jump-page">
    <header className="coach-module-heading jump-hero">
      <JumpGraphic/>
      <div><h1>Simkoll Jump<ModuleHelp moduleKey="jump" /></h1>
        <p>Spänsttest i testversion. Mät flygtid och hopphöjd med mobilkameran.</p></div>
    </header>
    <div className="jump-card">
      <label>Simmare
        <select value={person} onChange={e=>setPerson(e.target.value)}>
          <option value="">Snabbtest utan namn</option>
          {roster.map(p=><option key={p.id} value={p.id}>{p.displayName}</option>)}
        </select>
      </label>
      {jumps.length>0 && <div className="jump-series">
        <div><small>Bäst av {jumps.length}</small><strong>{cm(best)} cm</strong></div>
        {jumps.map((j,i)=><div key={i}><b>{cm(j.cm)} cm</b><small>{j.ms} ms</small></div>)}
      </div>}
      <button className="jump-go" onClick={()=>setCapture({})}><Icon name="camera"/>{jumps.length ? 'Nästa hopp' : 'Öppna kameran'}</button>
      <button onClick={()=>picker.current.click()}><Icon name="film"/>Välj en film</button>
      <input ref={picker} type="file" accept="video/*" hidden onChange={e=>{
        const file = e.target.files?.[0]
        if (file) setCapture({source:file})
        e.target.value=''
      }}/>
      <p className="jump-hint">En film får vara högst 8 sekunder. Använd normal hastighet, aldrig slowmotion.</p>
      {jumps.length>0 && <button onClick={()=>setAttempts(attempts.filter(a=>a.person!==person))}>Nollställ {name}</button>}
    </div>
    <div className="jump-tips">
      <h2>Så får du en bra mätning</h2>
      <ol>
        <li>Ställ mobilen stadigt nära golvet. Filma fötterna framifrån mot ett enfärgat golv.</li>
        <li>Stå still under nedräkningen. När det står ”Hoppa nu!” hoppar du rakt upp med händerna på höfterna och landar på samma plats.</li>
        <li>Kontrollera frånskjut och landning. Olika kroppsställningar kan påverka höjden.</li>
      </ol>
      <p><Icon name="lock"/>Originalfilmen stannar på enheten. {ai.enabled && 'Om du väljer AI kan du godkänna att skicka bildutsnitt eller en ljudlös videokopia till OpenAI. '}Resultaten försvinner när du lämnar vyn eller byter gruppfilter.</p>
    </div>
    {capture && <Capture ai={ai} name={name} source={capture.source} onClose={()=>setCapture(null)} onSave={save}/>}
  </section>
}
