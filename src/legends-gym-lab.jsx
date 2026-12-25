import React,{useState} from 'react'
import {defaultGym,gymError,gymLoad,gymLoads,gymModes,gymNumber,gymProgress} from '../shared/legends-gym.js'
import {roundRules} from '../shared/legends-training.js'
import {StudioBar,useStudioEditor} from './legends-studio-editor.jsx'

function preview(mode,gainz,config){
  const {max,next}=gymProgress(mode,gainz,config)
  const rules=roundRules(mode,0,null,{kg:max,pb:true,window:config[mode].window})
  return {weight:gymLoad(mode,max),remaining:next?next.gainz-gainz+' Gainz':'Klar',
    zone:Math.round(2*rules.window*rules.period)+' ms',max,next}
}

export default function GymLab({Numeric}){
  const editor=useStudioEditor('gym',defaultGym)
  const {value,change,live,busy}=editor
  const [mode,select]=useState('bench'),[gainz,simulate]=useState(15)
  const {steps,skill,title,effect}=gymModes[mode]
  const row=value[mode]
  const edit=(key,n)=>change({...value,[mode]:{...row,[key]:n}},mode+key)
  const current=preview(mode,gainz,live)
  const problem=gymError(value)
  const draft=preview(mode,gainz,problem?live:value)
  const loads=gymLoads(mode,problem?live:value)
  return <section className="bl-lab" aria-label="Gymmet i Balansstudion">
    <div className="bl-grid">
      <div className="bal-panel">
        <div className="bal-head"><h3>Gymmet 2.0</h3><span>Tre övningar</span></div>
        <div className="bl-shortcuts" role="group" aria-label="Gymövning">
          {Object.entries(gymModes).map(([id,m])=><button type="button" key={id} aria-pressed={id===mode} onClick={()=>select(id)}>{m.title}</button>)}
        </div>
        <fieldset className="gym-lab-fields" key={mode} disabled={busy}>
          <label>{mode==='pullup'?'Extravikt':'Viktsteg'} (kg)
            <select value={row.step} onChange={e=>edit('step',Number(e.target.value))}>
              {steps.map(n=><option key={n} value={n}>{gymNumber(n)}</option>)}
            </select>
          </label>
          <Numeric label="Gainz-krav (%)" max={200} value={row.gainz} onChange={n=>edit('gainz',n)}/>
          <Numeric label="Grön zon (%)" max={130} value={row.window} onChange={n=>edit('window',n)}/>
        </fieldset>
        {problem&&<p role="status">{problem} Förhandsvisningen använder dagens regler.</p>}
        <p>100 % följer grundspelet. Ett högre Gainz-krav ger långsammare upplåsning. En bredare grön zon ger mer tid att släppa knappen.</p>
        <p><b>{skill} i bassängen</b> · {effect}.</p>
        <p>{mode==='pullup'?'Utan vikt räknas chins i rad. Med extravikt krävs tre godkända i följd.':'Tre godkända repetitioner i rad krävs för PB.'} PB-försök är gratis och ger inga Gainz eller XP.</p>
        <details key={mode+'-loads'}><summary>Alla viktsteg <span>{loads.length} steg</span></summary>
          <div className="gym-load-list">{loads.map(({kg,gainz:n})=><button key={kg} type="button" aria-pressed={kg===draft.max} onClick={()=>simulate(n)}>
            {gymLoad(mode,kg)} <small>{n} Gainz</small></button>)}</div>
        </details>
      </div>
      <div className="bal-panel bl-preview">
        <div className="bal-head"><h3>Prova {title.toLowerCase()}</h3><span>Testavatar</span></div>
        <div className="bl-stage">
          <div className="gym-lab-plate" aria-hidden="true"><div/></div>
          <div><small>Ditt förslag · {skill}</small><h3>{draft.weight}</h3>
            <div className="bl-meter"><i style={{width:(draft.next?100*gainz/draft.next.gainz:100)+'%'}}/></div>
            {draft.next?draft.remaining+' till '+gymLoad(mode,draft.next.kg):'Alla vikter upplåsta'}
          </div>
        </div>
        <label><span>Gainz i {title.toLowerCase()} <output>{gymNumber(gainz)}</output></span>
          <input type="range" min="0" max={Math.max(gainz,loads.at(-1).gainz)} value={gainz} onChange={e=>simulate(e.target.valueAsNumber)}/>
        </label>
        <div className="bl-shortcuts">{[0,5,15,50,120,300].map(n=><button type="button" key={n} aria-pressed={n===gainz} onClick={()=>simulate(n)}>{n}</button>)}</div>
        <div className="bl-compare" aria-live="polite">
          <span>{title}</span><span>I spelet</span><span>Ditt förslag</span>
          {Object.entries({weight:'Tyngsta vikt',remaining:'Till nästa',zone:'PB-zon'}).map(([key,label])=><React.Fragment key={key}>
            <span>{label}</span><b>{current[key]}</b><strong>{draft[key]}</strong>
          </React.Fragment>)}
        </div>
        <p>PB-zonen visar tiden i grönt vid första repetitionen med högsta upplåsta vikt. Sparade rekord och Gainz finns kvar när reglerna ändras.</p>
      </div>
    </div>
    <StudioBar editor={editor} problem={problem}/>
  </section>
}
