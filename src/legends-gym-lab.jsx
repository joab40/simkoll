import { figureLabel } from '../shared/legends-special.js'
import React,{useState} from 'react'
import {defaultGym,gymError,gymLoad,gymModes,gymNumber,gymGreenMs} from '../shared/legends-gym.js'
import {strengthLoads,strengthProgress,strengthen,pullupEndurance} from '../shared/legends-strength.js'
import {defaultCareer} from '../shared/legends-levels.js'
import {roundRules} from '../shared/legends-training.js'
import {StudioBar,useStudioEditor} from './legends-studio-editor.jsx'

function preview(mode,profile,days,repeats,simulated,config,kg){
  const view={gymProfile:profile,gymDay:'test'}
  const earned=simulated&&!config.progression.simulation?0:strengthen(view,mode,config,{sets:repeats,simulated}).earned
  const {max,next,rank,progress,remaining,points,loads,capacity}=strengthProgress(mode,{...view,strength:{[mode]:{points:days*earned}}},config)
  const pbRules=weight=>roundRules(mode,0,null,{kg:weight,pb:true,window:config[mode].window,capacity})
  const test=loads.some(row=>row.kg===kg)&&pbRules(kg)
  const testZone=i=>test?gymGreenMs(test,i)+' ms':kg>max?'Låst':'Saknas'
  const streakZone=(level,rep)=>{
    const streak=roundRules('pullup',0,null,{kg:0,pb:true,window:config.pullup.window,endurance:pullupEndurance(level,points,config)})
    return gymGreenMs(streak,rep-1)+' ms'
  }
  return {weight:gymLoad(mode,max),remaining:!next?'Klar':earned?Math.ceil(remaining/earned)+' dagar':'Pausad',
    first:testZone(0),last:testZone(2),
    ...(mode==='pullup'&&{youth:streakZone(1,8),senior:streakZone(defaultCareer.senior,45)}),
    zone:gymGreenMs(pbRules(max),0)+' ms',max,next,rank,progress,earned}
}

export default function GymLab({Numeric}){
  const editor=useStudioEditor('gym',defaultGym)
  const {value,change,live,busy}=editor
  const [mode,select]=useState('bench'),[days,simulate]=useState(60)
  const [testWeight,setTestWeight]=useState(null)
  const [profile,setProfile]=useState('Öppen'),[repeats,sets]=useState(1),[simulated,auto]=useState(false)
  const {steps,skill,title,effect}=gymModes[mode]
  const row=value[mode]
  const edit=(key,n)=>change({...value,[mode]:{...row,[key]:n}},mode+key)
  const adjust=(key,n)=>change({...value,progression:{...value.progression,[key]:n}},key)
  const problem=gymError(value)
  const loads=strengthLoads(mode,profile,problem?live:value)
  const weights=loads.filter(row=>row.kg>0)
  const kg=weights.find(row=>row.kg===testWeight)?.kg??weights[0].kg
  const current=preview(mode,profile,days,repeats,simulated,live,kg)
  const draft=preview(mode,profile,days,repeats,simulated,problem?live:value,kg)
  return <section className="bl-lab" aria-label="Gymmet i Balansstudion">
    <div className="bl-grid">
      <div className="bal-panel">
        <div className="bal-head"><h3>Gymmet 2.0</h3><span>Fyra övningar</span></div>
        <div className="bl-shortcuts" role="group" aria-label="Gymövning">
          {Object.entries(gymModes).map(([id,m])=><button type="button" key={id} aria-pressed={id===mode} onClick={()=>select(id)}>{m.title}</button>)}
        </div>
        <fieldset className="gym-lab-fields" key={mode} disabled={busy}>
          <label>{mode==='pullup'?'Extravikt':'Viktsteg'} (kg)
            <select value={row.step} onChange={e=>edit('step',Number(e.target.value))}>
              {steps.map(n=><option key={n} value={n}>{gymNumber(n)}</option>)}
            </select>
          </label>
          <Numeric label="Träningskrav (%)" min={50} max={200} value={row.gainz} onChange={n=>edit('gainz',n)}/>
          <Numeric label="Grön zon (%)" min={60} max={130} value={row.window} onChange={n=>edit('window',n)}/>
        </fieldset>
        <div className="bal-head"><h3>Styrkeutveckling</h3></div>
        <fieldset className="gym-lab-fields" disabled={busy}>
          <Numeric label="Upprepning (%)" max={75} value={value.progression.repeat} onChange={n=>adjust('repeat',n)}/>
          <Numeric label="Simulering (%)" max={100} value={value.progression.coach} onChange={n=>adjust('coach',n)}/>
        </fieldset>
        <div className="bl-shortcuts" role="group" aria-label="Simulera träning i hela spelet">
          {[true,false].map(flag=><button type="button" disabled={busy} key={String(flag)} aria-pressed={flag===value.progression.simulation}
            onClick={()=>adjust('simulation',flag)}>Simulering {flag?'på':'av'}</button>)}
        </div>
        <p>Valet gäller även landträning och simsätt. Upprepning styr hur mycket varje ny serie av samma övning ger jämfört med den förra under en dag. Simulering anger andelen av en perfekt serie när tränaren sköter passet. Gainz och XP påverkas inte av de här två valen.</p>
        {problem&&<p role="status">{problem} Förhandsvisningen använder dagens regler.</p>}
        <p>100 % följer grundspelet. Ett högre träningskrav ger långsammare upplåsning. En bredare grön zon ger mer tid att släppa knappen.</p>
        <p><b>{skill} i bassängen</b> · {effect}.</p>
        <p>{mode==='pullup'?'Utan vikt räknas chins i rad. Med extravikt krävs tre godkända i följd.':'Tre godkända repetitioner i rad krävs för PB.'} PB-försök är gratis och ger inga Gainz eller XP.</p>
        <details key={mode+'-loads'}><summary>Alla viktsteg <span>{loads.length} steg</span></summary>
          <div className="gym-load-list">{loads.map(({kg,points:n})=><button key={kg} type="button" aria-pressed={kg===draft.max} disabled={!draft.earned} onClick={()=>simulate(Math.ceil(n/draft.earned))}>
            {gymLoad(mode,kg)} <small>{draft.earned?Math.ceil(n/draft.earned)+' d':'–'}</small></button>)}</div>
        </details>
      </div>
      <div className="bal-panel bl-preview">
        <div className="bal-head"><h3>Prova {title.toLowerCase()}</h3><span>Testavatar</span></div>
        <div className="bl-shortcuts" role="group" aria-label="Styrkeprofil">{['Dam','Herr','Öppen'].map(id=>
          <button type="button" key={id} aria-pressed={profile===id} onClick={()=>setProfile(id)}>{figureLabel(id)}</button>)}</div>
        <div className="bl-stage">
          <div className="gym-lab-plate" aria-hidden="true"><div/></div>
          <div><small>{figureLabel(profile)} · {draft.rank}</small><h3>{draft.weight}</h3>
            <div className="bl-meter"><i style={{width:(draft.progress*100)+'%'}}/></div>
            {!draft.earned?'Ingen styrkeutveckling':draft.next?draft.remaining+' till '+gymLoad(mode,draft.next.kg):'Alla vikter upplåsta'}
          </div>
        </div>
        <div className="bl-shortcuts">{[false,true].map(id=><button type="button" key={String(id)} aria-pressed={simulated===id}
          onClick={()=>auto(id)}>{id?'Simulerat pass':'5 av 5 träffar'}</button>)}</div>
        <label><span>Serier per träningsdag <output>{repeats}</output></span>
          <input type="range" min="1" max="6" value={repeats} onChange={e=>sets(e.target.valueAsNumber)}/>
        </label>
        <label><span>Träningsdagar i {title.toLowerCase()} <output>{days}</output></span>
          <input type="range" min="0" max={Math.max(days,750,draft.earned?Math.ceil(loads.at(-1).points/draft.earned):0)} value={days} onChange={e=>simulate(e.target.valueAsNumber)}/>
        </label>
        <div className="bl-shortcuts">{[0,7,30,90,365,750].map(n=><button type="button" key={n} aria-pressed={n===days} onClick={()=>simulate(n)}>{n}</button>)}</div>
        <label>{mode==='pullup'?'Jämför PB-försök med samma extravikt':'Jämför PB-försök på samma vikt'}
          <select value={kg} onChange={e=>setTestWeight(Number(e.target.value))}>
            {weights.map(row=><option key={row.kg} value={row.kg}>{gymLoad(mode,row.kg)}</option>)}
          </select>
        </label>
        <div className="bl-compare" aria-live="polite">
          <span>{title}</span><span>I spelet</span><span>Ditt förslag</span>
          {Object.entries({weight:'Tyngsta vikt',rank:'Styrkenivå',remaining:'Till nästa',zone:'PB-zon',
            first:gymLoad(mode,kg)+' · rep 1',last:gymLoad(mode,kg)+' · rep 3',
            ...(mode==='pullup'&&{youth:'Ungdom · rep 8',senior:'Senior · rep 45'})}).map(([key,label])=><React.Fragment key={key}>
            <span>{label}</span><b>{current[key]}</b><strong>{draft[key]}</strong>
          </React.Fragment>)}
        </div>
        {mode==='pullup'&&<p>Mer dragstyrka ger längre tid i grönt med samma extravikt. Raderna Ungdom och Senior gäller chins utan vikt, där även karriärnivån påverkar tempot och zonen.</p>}
        <p>Välj en vikt och öka antalet träningsdagar för att se hur tiden i grönt förändras. Låst betyder att vikten kräver mer träning. Saknas betyder att viktsteget inte ingår i de reglerna.</p>
        <p>Vikterna är spelvärden för avatarens tävlingsklass. Varje övning utvecklas separat. PB-zonen visar tiden i grönt vid första repetitionen med högsta upplåsta vikt. Sparade rekord och Gainz finns kvar när reglerna ändras.</p>
      </div>
    </div>
    <StudioBar editor={editor} problem={problem}/>
  </section>
}
