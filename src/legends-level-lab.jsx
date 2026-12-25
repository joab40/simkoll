import React,{useState} from 'react'
import { defaultEnergyRules } from '../shared/legends-energy.js'
import { defaultLevels,levelAt,levelGains,levelsError,xpForLevel } from '../shared/legends-levels.js'
import { gameXp } from './legends-graphics/development.js'
import { StudioBar,useStudioEditor } from './legends-studio-editor.jsx'
import { usePublished } from './legends-studio-context.js'
import './legends-level-lab.css'

const fmt=n=>n.toLocaleString('sv-SE')
const fields=[['xp','XP',9999],['coins','Mynt',100],['energy','Energi',25]]

function Preview({xp,live,value}){
  const current=levelAt(xp,live)
  const stage=levelAt(xp,value)
  const earned=levelGains(1,stage.level,value)
  const before=levelGains(1,current.level,live)
  return <>
    <div className="bl-stage">
      <div className="bl-emblem"><strong>{stage.level}</strong></div>
      <div><small>Ditt förslag · {fmt(xp)} XP</small>
        <h3>Nivå {stage.level}</h3>
        <div className="bl-meter"><i style={{width:stage.percent+'%'}}/></div>
        {fmt(stage.remaining)} XP till nivå {stage.level+1}
      </div>
    </div>
    <div className="bl-compare" aria-live="polite">
      <span>Totalt</span><span>I spelet</span><span>Ditt förslag</span>
      {[['Nivå',current.level,stage.level],['Mynt',before.coins,earned.coins],['Energi',before.energy,earned.energy]].map(([label,a,b])=>
        <React.Fragment key={label}><span>{label}</span><b>{fmt(a)}</b><strong>{fmt(b)}</strong></React.Fragment>)}
    </div>
  </>
}

export default function LevelLab({Numeric}){
  const editor=useStudioEditor('levels',defaultLevels)
  const {live,value,change,busy}=editor
  const {welcome,daily}=usePublished('energy')?.value||defaultEnergyRules
  const day=Math.round(gameXp(welcome+daily))
  const [xp,setXp]=useState(day)
  const problem=levelsError(value)
  const max=Math.max(1000,xp,problem?0:xpForLevel(10,value))
  function edit(i,key,n){
    const row=i===value.steps.length?value.repeat:value.steps[i]
    const patch={...row,[key]:n}
    change(i===value.steps.length?{...value,repeat:patch}:
      {...value,steps:value.steps.map((step,j)=>j===i?patch:step)},i+key)
  }
  return <section className="bl-lab" aria-label="Nivåer och bonusar">
    <div className="bl-grid">
      <div className="bal-panel">
        <div className="bal-head"><h3>XP-kurvan</h3><span>Avatarnivå</span></div>
        <p>Ange total XP för nivå 2–7. Välj hur många mynt och hur mycket energi varje nivå ger.</p>
        <fieldset className="bl-table" disabled={busy}>
          <div><span>Nivå</span>{fields.map(([,label])=><span key={label}>{label}</span>)}</div>
          {[...value.steps,value.repeat].map((row,i)=>{
            const repeat=i===value.steps.length
            const label=repeat?'Från nivå 8':'Nivå '+(i+2)
            return <div key={i} data-repeat={repeat}>
              <b>{repeat?'8+':i+2}</b>
              {fields.map(([key,title,limit])=><Numeric compact key={key} label={label+' · '+title}
                min={key==='xp'?(repeat?50:1):0} max={limit} value={row[key]} onChange={n=>edit(i,key,n)}/>)}
            </div>
          })}
        </fieldset>
        <p>Från nivå 8 är XP ett tillägg per nivå. {!problem&&'Nivå 8 börjar vid '+fmt(xpForLevel(8,value))+' XP.'}</p>
      </div>
      <div className="bal-panel bl-preview">
        <div className="bal-head"><h3>Prova en karriär</h3><span>Ny simmare</span></div>
        {problem?<p role="status">{problem}</p>:<Preview xp={xp} live={live} value={value}/>}
        <label><span>Intjänad XP <output>{fmt(xp)} XP</output></span>
          <input type="range" min="0" max={max} value={xp} onChange={e=>setXp(e.target.valueAsNumber)}/>
        </label>
        <div className="bl-shortcuts">
          {[[day,'Dag ett'],[100,'100 XP'],[500,'500 XP']].map(([n,name])=>
            <button type="button" key={name} aria-pressed={xp===n} onClick={()=>setXp(n)}>{name}</button>)}
        </div>
        <p>Dag ett ger {fmt(day)} XP om simmaren använder all startenergi ({welcome}) och dagsenergi ({daily}) i Träningscenter. Nivåbonusarna sparas i exemplet.</p>
      </div>
    </div>
    <p>Alla behåller sin XP. Nivån kan ändras. Spelet ger bonus en gång för varje uppnådd nivå, även på befintliga konton. Färdigheter och utrustningskrav följer träningen som tidigare.</p>
    <StudioBar editor={editor} problem={problem}/>
  </section>
}
