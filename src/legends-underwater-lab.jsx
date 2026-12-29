import React,{useState} from 'react'
import { initial,presets,strokeName } from '../shared/legends-player.js'
import { strokes } from '../shared/legends-special.js'
import { defaultTechniques,streamlineFields } from '../shared/legends-technique.js'
import { breakoutRules } from '../shared/legends-rhythm.js'
import { drillFlow } from './legends-arena/breakout.js'
import { StudioBar,useStudioEditor } from './legends-studio-editor.jsx'
import UnderwaterPlayback from './legends-underwater-playback.jsx'
import { speedLabel } from './legends-turn-playback.jsx'
import './legends-start-lab.css'

const example={...initial,...presets[4]}
export default function UnderwaterLab(){
  const editor=useStudioEditor('technique',defaultTechniques)
  const [stroke,choose]=useState('freestyle')
  const [level,setLevel]=useState(100)
  const settings=editor.value[stroke]
  const rules=breakoutRules(stroke,false)
  const preview=values=>drillFlow(rules,rules.targets,level,values)
  const draft=preview(settings)
  const live=preview(editor.live[stroke])
  function apply(values,id){
    editor.change({...editor.value,[stroke]:{...settings,...values}},id&&stroke+id)
  }
  return <section className="start-lab under-lab" aria-label="Undervatten och uppgång i Balansstudion">
    <StudioBar editor={editor}/>
    <div className="start-strokes" role="group" aria-label="Simsätt för uppgång">
      {strokes.map(key=><button type="button" key={key} aria-pressed={key===stroke} onClick={()=>choose(key)}>{strokeName(key)}</button>)}
    </div>
    <div className="bal-layout">
      <div className="bal-stack bal-panel">
        <div className="bal-head"><h3>Undervatten och uppgång</h3></div>
        {streamlineFields.map(([id,label,,min,max,step,unit])=>{
          const value=settings[id],text=value+(unit==='°'?'':' ')+unit
          return <label key={id}><span>{label} <b>{text}</b></span>
            <input type="range" min={min} max={max} step={step} disabled={editor.busy} value={value}
              aria-label={label} aria-valuetext={text} onChange={e=>apply({[id]:Number(e.target.value)},id)}/>
          </label>
        })}
        <div className="start-range">
          <div><small>Fart kvar i spelet</small><strong>{live.kept} %</strong>{speedLabel(live.firstSpeed)}</div>
          <div><small>Fart kvar i utkastet</small><strong>{draft.kept} %</strong>{speedLabel(draft.firstSpeed)}</div>
        </div>
        <button type="button" disabled={editor.busy} onClick={()=>apply(Object.fromEntries(streamlineFields.map(([key,,v])=>[key,v])))}>
          Återställ undervatten och uppgång</button>
      </div>
      <div className="bal-panel">
        <div className="bal-stack">
          <h3>{strokeName(stroke)} · {rules.breast?'Svaldrag och benspark':'Delfinkickar'}</h3>
          <UnderwaterPlayback key={stroke} model={example} {...{stroke,settings,level}} against={0} label="Grundnivå" studio/>
          <label><span>Testa undervattensnivå <b>{level} / 100</b></span>
            <input aria-label="Testa undervattensnivå" type="range" min={0} max={100} value={level}
              onChange={e=>setLevel(Number(e.target.value))}/>
          </label>
          <div className="start-range">
            <div><small>{rules.breast?'Bröstbenspark':'Sista kicken'}</small><strong>{speedLabel(draft.kickSpeed)}</strong></div>
            <div><small>Första armtaget</small><strong>{speedLabel(draft.firstSpeed)}</strong></div>
          </div>
          <p>Båda simmarna använder utkastet och träffar alla fyra ringar. Testnivån gäller bara här.
            Vid full nivå är farttappet 4 % med perfekt tajming. Uppgångsvinkeln mäts från vattenytan.</p>
        </div>
      </div>
    </div>
    <div className="bal-foot">Reglagen styr rörelsen i Uppgången och nya lopp. Du delar utkast med Starter,
      Vändningar och Simteknikstudion. Alla fyra simsätt publiceras tillsammans. Sparade resultat behålls.</div>
  </section>
}
