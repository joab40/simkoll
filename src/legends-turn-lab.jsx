import React,{useState} from 'react'
import { initial,presets,strokeName } from '../shared/legends-player.js'
import { defaultTechniques } from '../shared/legends-technique.js'
import { exitTarget,flipTurn,turnFields,turnProfile,turnTarget } from '../shared/legends-turn.js'
import { StudioBar,useStudioEditor } from './legends-studio-editor.jsx'
import TurnPlayback,{exitLabel,seconds,speedLabel} from './legends-turn-playback.jsx'
import './legends-start-lab.css'

const example={...initial,...presets[4]}

export default function TurnLab(){
  const editor=useStudioEditor('technique',defaultTechniques)
  const [stroke,choose]=useState('freestyle')
  const [level,setLevel]=useState(100)
  const flip=flipTurn(stroke)
  const settings=editor.value[stroke]
  const fields=turnFields(flip)
  const turn=turnProfile(flip,level,settings)
  function apply(values,id){
    editor.change({...editor.value,[stroke]:{...settings,...values}},id&&stroke+id)
  }
  function field([id,label,,min,max,step,unit]){
    const target=id==='push'
    const name=target?'Målvinkel ut från väggen':label
    const value=target?turn.target:settings[id]
    const text=target?exitLabel(value):value+(unit==='°'?'':' ')+unit
    return <label key={id}><span>{name} <b>{text}</b></span>
      <input type="range" min={target?exitTarget-max:min} max={target?exitTarget-min:max}
        step={step} disabled={editor.busy} value={value} aria-label={name} aria-valuetext={text}
        onChange={e=>apply({[id]:target?exitTarget-Number(e.target.value):Number(e.target.value)},id)}/>
    </label>
  }
  return <section className="start-lab" aria-label="Vändningar i Balansstudion">
    <StudioBar editor={editor}/>
    <div className="start-strokes" role="group" aria-label="Simsätt för vändning">
      {['freestyle','breaststroke','butterfly','backstroke'].map(key=>
        <button type="button" key={key} aria-pressed={key===stroke} onClick={()=>choose(key)}>{strokeName(key)}</button>)}
    </div>
    <div className="bal-layout">
      <div className="bal-stack bal-panel">
        <div className="bal-head"><h3>Vändning och frånskjut</h3></div>
        {fields.map(field)}
        <div className="start-range">
          <div><small>Mål i spelet</small><strong>{exitLabel(turnTarget(editor.live[stroke]))}</strong></div>
          <div><small>Mål i utkastet</small><strong>{exitLabel(turn.target)}</strong></div>
        </div>
        <button type="button" disabled={editor.busy} onClick={()=>apply(Object.fromEntries(fields.map(([key,,v])=>[key,v])))}>
          Återställ vändningen</button>
      </div>
      <div className="bal-panel">
        <div className="bal-stack">
          <h3>{flip?'Voltvändning':'Tvåhandsvändning'} · {strokeName(stroke)}</h3>
          <TurnPlayback key={stroke} model={example} {...{stroke,settings,level}} studio/>
          <label><span>Testa vändningsnivå <b>{level} / 100</b></span>
            <input aria-label="Testa vändningsnivå" type="range" min={0} max={100} value={level}
              onChange={e=>setLevel(Number(e.target.value))}/>
          </label>
          <div className="start-range">
            <div><small>Rotation</small><strong>{seconds(turn.rotation)}</strong></div>
            <div><small>Fotkontakt</small><strong>{seconds(turn.contact)}</strong></div>
          </div>
          <p>Välj Frånskjut och dra i nivåreglaget för att jämföra samma ögonblick. Testnivån gäller bara här.</p>
          <p>Vid full nivå har fotkontakten kortats med 80 ms. Simmaren skjuter ifrån med {speedLabel(turnProfile(flip,100,settings).velocity)} längs målvinkeln.
            I Vändningsjakten styr sista trycket vinkeln.</p>
        </div>
      </div>
    </div>
    <div className="bal-foot">Inställningarna styr rörelsen i träning och lopp. Tävlingsklockan och sparade resultat behålls.
      Du delar utkast med Starter och Simteknikstudion. När du publicerar följer alla fyra simsätten med.</div>
  </section>
}
