import React,{useEffect,useRef,useState} from 'react'
import { angleScale,degrees,entryFields,entryRange } from '../shared/legends-entry.js'
import { initial,presets,strokeName } from '../shared/legends-player.js'
import { defaultTechniques } from '../shared/legends-technique.js'
import { StudioBar,useStudioEditor } from './legends-studio-editor.jsx'
import { EntryGuide } from './legends-entry-guide.jsx'
import './legends-start-lab.css'

const strokes=['freestyle','breaststroke','butterfly','backstroke']

// Keep the viewport warm while editing. Only a change of stroke needs
// a new swimmer. Reuse the practice camera, joints and contact clock.
function Preview({stroke,settings}){
  const canvas=useRef(null),guide=useRef(null)
  const [scene,setScene]=useState(null)
  const [failed,fail]=useState(false)
  const [playing,play]=useState(false)
  const back=stroke==='backstroke'
  const {target,arm}=angleScale(back,settings)
  useEffect(()=>{
    let closed=false,view
    const unavailable=()=>{if(!closed)fail(true)}
    import('./legends-arena/start-scene.js').then(({startScene})=>{
      if(closed)return
      view=startScene(canvas.current,{...initial,...presets[4]},stroke,settings,guide.current,unavailable)
      if(view)setScene(view)
    }).catch(unavailable)
    return ()=>{closed=true;view?.dispose()}
  },[stroke])
  useEffect(()=>{
    if(!scene||failed)return
    const contact=scene.lock(target,settings)
    if(!playing){scene.render(contact,0);return}
    let frame,last,start
    const tick=now=>{
      start??=now
      const t=(now-start)*.0005-.30
      if(t>contact+1.12){play(false);return}
      scene.render(t,now-(last??now))
      last=now
      frame=requestAnimationFrame(tick)
    }
    frame=requestAnimationFrame(tick)
    return ()=>cancelAnimationFrame(frame)
  },[scene,failed,playing,settings,target])
  return <div className="bal-stack">
    <div className="bal-head">
      <h3>{back?'Ryggstart':'Pallstart'} · {strokeName(stroke)}</h3>
      <button type="button" disabled={!scene||failed} onClick={()=>play(!playing)}>
        {playing?'Visa ingång':'▷ Spela i halvfart'}</button>
    </div>
    <div className="start-viewport">
      <canvas ref={canvas} aria-label="Start i 3D från sidan"/>
      {(!scene||failed)&&<span>{failed?'3D-vyn är inte tillgänglig. Du kan ändå ställa in vinklarna.':'Laddar startbanan…'}</span>}
      <EntryGuide guide={guide} hidden={!scene||failed||playing} target={target} angle={target} arm={back?arm:null}/>
    </div>
    <p>{back?'Turkost visar linjen från höften till axlarna. Gult visar underarmen. Följ hur höften kommer upp och kroppen bildar en båge.':
      'Turkost visar linjen från höften till fingertopparna. Följ hur bakre foten släpper först och händerna går i tillsammans.'}
      {' '}Vinkeln mäts mot vattenytan vid första handkontakten.</p>
  </div>
}

export default function StartLab(){
  const editor=useStudioEditor('technique',defaultTechniques)
  const [stroke,choose]=useState(strokes[0])
  const back=stroke==='backstroke'
  const settings=editor.value[stroke]
  const fields=entryFields(back)
  const scale=angleScale(back,settings)
  const live=angleScale(back,editor.live[stroke])
  function apply(values,id){
    editor.change({...editor.value,[stroke]:{...settings,...values}},id&&stroke+id)
  }
  function copy(){
    const next={...editor.value}
    for(const key of strokes.slice(0,3))next[key]={...next[key],blockEntry:scale.target,blockWindow:scale.zone}
    editor.change(next)
  }
  return <section className="start-lab" aria-label="Startteknik i Balansstudion">
    <StudioBar editor={editor}/>
    <div className="start-strokes" role="group" aria-label="Simsätt för start">
      {strokes.map(key=><button type="button" key={key} aria-pressed={key===stroke} onClick={()=>choose(key)}>
        {strokeName(key)}</button>)}
    </div>
    <div className="bal-layout">
      <div className="bal-stack bal-panel">
        <div className="bal-head"><h3>Ingång i vattnet</h3><span>{back?'Från väggen':'Från pallen'}</span></div>
        {fields.map(([id,label,,min,max,step])=>
          <label key={id}><span>{label} <b>{degrees(settings[id])}</b></span>
            <input type="range" min={min} max={max} step={step} disabled={editor.busy}
              value={settings[id]} aria-label={label} aria-valuetext={degrees(settings[id])}
              onChange={e=>apply({[id]:Number(e.target.value)},id)}/>
          </label>)}
        <div className="start-range">
          <div><small>I spelet</small><strong>{entryRange(live)}</strong></div>
          <div><small>Grön zon i utkastet</small><strong>{entryRange(scale)}</strong></div>
        </div>
        {!back&&<button type="button" disabled={editor.busy} onClick={copy}>Använd för alla tre pallstarter</button>}
        <button type="button" disabled={editor.busy} onClick={()=>apply(Object.fromEntries(fields.map(([key,,v])=>[key,v])))}>
          Återställ den här starten</button>
      </div>
      <div className="bal-panel"><Preview key={stroke} stroke={stroke} settings={settings}/></div>
    </div>
    <div className="bal-foot">Målvinkeln styr rörelsen i loppen. Den gröna zonen hjälper spelaren i startträningen.
      Du delar utkast med Simteknikstudion. När du publicerar följer alla fyra simsätten med.</div>
  </section>
}
