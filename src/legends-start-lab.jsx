import React,{useState} from 'react'
import { angleScale,backCue,backFlightFields,degrees,entryFields,entryRange,flightFields,sweepCue } from '../shared/legends-entry.js'
import { initial,presets,strokeName } from '../shared/legends-player.js'
import { defaultTechniques } from '../shared/legends-technique.js'
import { StudioBar,useStudioEditor } from './legends-studio-editor.jsx'
import StartPlayback from './legends-start-playback.jsx'
import './legends-start-lab.css'

const strokes=['freestyle','breaststroke','butterfly','backstroke']

const example={...initial,...presets[4]}
const format=(value,unit)=>unit==='°'?degrees(value):value+' '+unit

export default function StartLab(){
  const editor=useStudioEditor('technique',defaultTechniques)
  const [stroke,choose]=useState(strokes[0])
  const back=stroke==='backstroke'
  const settings=editor.value[stroke]
  const [level,setLevel]=useState(100)
  const motion=back?backFlightFields:flightFields
  const fields=[...entryFields(back),...motion]
  const scale=angleScale(back,settings)
  const live=angleScale(back,editor.live[stroke])
  function apply(values,id){
    editor.change({...editor.value,[stroke]:{...settings,...values}},id&&stroke+id)
  }
  function copy(){
    const next={...editor.value}
    const values=Object.fromEntries(fields.map(([id])=>[id,settings[id]]))
    for(const key of strokes.slice(0,3))next[key]={...next[key],...values}
    editor.change(next)
  }
  function field([id,label,,min,max,step,unit]){
    const text=format(settings[id],unit)
    return <label key={id}><span>{label} <b>{text}</b></span>
      <input type="range" min={min} max={max} step={step} disabled={editor.busy}
        value={settings[id]} aria-label={label} aria-valuetext={text}
        onChange={e=>apply({[id]:Number(e.target.value)},id)}/>
    </label>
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
        {entryFields(back).map(field)}
        <div className="start-range">
          <div><small>I spelet</small><strong>{entryRange(live)}</strong></div>
          <div><small>Grön zon i utkastet</small><strong>{entryRange(scale)}</strong></div>
        </div>
        <h3>{back?'Båge och ingång':'Bensvep från pall'}</h3>
        {motion.map(field)}
        {back?<p>Höften lyfter tidigare och benen följer närmare händernas ingång. Centimetrarna gäller en normalstor avatar. Sätt de tre första reglagen till noll för att stänga av progressionen.</p>:<>
          <p>Lyftet är lårets extra rotation från höften. Bensamlingen tidigareläggs gradvis på högre nivåer. Sätt lyftet till 0° för att stänga av svepet.</p>
          <button type="button" disabled={editor.busy} onClick={copy}>Använd för alla tre pallstarter</button>
        </>}
        <button type="button" disabled={editor.busy} onClick={()=>apply(Object.fromEntries(fields.map(([key,,v])=>[key,v])))}>
          Återställ den här starten</button>
      </div>
      <div className="bal-panel">
        <div className="bal-stack">
          <h3>{back?'Ryggstart':'Pallstart'} · {strokeName(stroke)}</h3>
          <StartPlayback key={stroke} model={example} stroke={stroke} settings={settings} level={level} studio/>
          <label><span>Testa startnivå <b>{level} / 100</b></span>
            <input aria-label="Testa startnivå" type="range" min={0} max={100} value={level}
              onChange={e=>setLevel(Number(e.target.value))}/>
          </label>
          <p>{back?backCue(level,settings):sweepCue(level,settings)}</p>
          <p>Testnivån gäller bara här. Välj {back?'Båge eller Fötter':'Bensvep eller Samling'} och dra i reglaget.
            I spelet väger Starter 65 %, Explosivitet 20 % och Teknik 15 %.</p>
          <p>{back?'Vid ingången visar turkost linjen från höften till axlarna. Gult visar underarmen.':'Vid ingången visar turkost vinkeln från höften till fingertopparna mot vattenytan.'}</p>
        </div>
      </div>
    </div>
    <div className="bal-foot">Målvinkeln styr rörelsen i loppen. Den gröna zonen hjälper spelaren i startträningen.
      Du delar utkast med Simteknikstudion. När du publicerar följer alla fyra simsätten med.</div>
  </section>
}
