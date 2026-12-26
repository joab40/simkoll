import React,{useState} from 'react'
import { defaultEnergyRules } from '../shared/legends-energy.js'
import { kmTime,trialPace } from '../shared/legends-km-engine.js'
import { initial,presets } from '../shared/legends-player.js'
import { careerRules,stageNames,careerStage,defaultLevels,levelAt,levelGains,levelsError,xpForLevel } from '../shared/legends-levels.js'
import { careerProgress,gameXp } from './legends-graphics/development.js'
import { StudioBar,useStudioEditor } from './legends-studio-editor.jsx'
import { usePublished } from './legends-studio-context.js'
import './legends-level-lab.css'

const fmt=n=>n.toLocaleString('sv-SE')
const fields=[['xp','XP',9999],['coins','Mynt',100],['energy','Energi',25]]

function CareerSettings({Numeric,value,change,busy,problem}){
  const rules=careerRules(value)
  const [pool,select]=useState(25)
  const event={distance:50,stroke:'breaststroke'}
  const times=[0,1].map(avatar=>trialPace(event,pool,{...initial,...presets[avatar],favoriteStroke:event.stroke},
    careerProgress({},{levels:problem?defaultLevels:value})).total)
  return <section className="bal-panel bl-career">
    <div className="bal-head"><h3>Simmarkarriären 2.0</h3><span>Klasser & fart</span></div>
    <div className="bl-grid">
      <div>
        <fieldset className="bl-inputs" disabled={busy}>
          {[['junior','Junior från nivå',2,75],['senior','Senior från nivå',3,150],
            ['gap','Tidsskillnad · % av VR-skillnaden',0,125],['qualify','Seniorkval · % av SR',100,120]].map(([key,label,min,max])=>
            <Numeric key={key} {...{label,min,max}} value={rules[key]} onChange={n=>change({...value,career:{...rules,[key]:n}},key)}/>)}
        </fieldset>
        <p>Alla börjar i Ungdom. Juniorer som klarar kvaltiden får jaga båda klubbrekorden i den grenen på Sverigetouren.</p>
      </div>
      {problem?<p role="status">{problem}</p>:<div className="bl-clock" aria-live="polite">
        <div className="bal-head"><b>50 m bröstsim</b><div>{[25,50].map(n=>
          <button type="button" key={n} aria-pressed={pool===n} onClick={()=>select(n)}>{n} m</button>)}</div></div>
        <div className="bl-times">{['Tjejer','Killar','Skillnad'].map((name,i)=>
          <div key={name}>{name}<strong>{i===2?((times[0]-times[1])/100).toFixed(2).replace('.',',')+' s':kmTime(times[i])}</strong></div>)}</div>
        <p>Ny avatar med bröstsim som specialitet och neutral tajming. Samma XP och Gainz i båda klasserna.</p>
      </div>}
    </div>
    <p>100 % ger hela tidsskillnaden mellan spelets världsrekord för varje gren och bassäng. Vid 0 % är grundtiden lika. Ändringar påverkar kommande lopp. Tidigare tider och klassbästan ligger kvar.</p>
  </section>
}

function Preview({xp,live,value}){
  const current=levelAt(xp,live)
  const stage=levelAt(xp,value)
  const earned=levelGains(1,stage.level,value)
  const before=levelGains(1,current.level,live)
  return <>
    <div className="bl-stage">
      <div className="bl-emblem"><strong>{stage.level}</strong></div>
      <div><small>Ditt förslag · {fmt(xp)} XP</small>
        <h3>Nivå {stage.level} · {stageNames[careerStage(stage.level,value)]}</h3>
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
  const max=Math.max(1000,xp,problem?0:xpForLevel(careerRules(value).senior,value))
  function edit(i,key,n){
    const row=i===value.steps.length?value.repeat:value.steps[i]
    const patch={...row,[key]:n}
    change(i===value.steps.length?{...value,repeat:patch}:
      {...value,steps:value.steps.map((step,j)=>j===i?patch:step)},i+key)
  }
  return <section className="bl-lab" aria-label="Nivåer och bonusar">
    <CareerSettings {...{Numeric,value,change,busy,problem}}/>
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
          {[[day,'Dag ett'],[100,'100 XP'],[500,'500 XP'],...(!problem?['junior','senior'].map(id=>[xpForLevel(careerRules(value)[id],value),stageNames[id]]):[])].map(([n,name])=>
            <button type="button" key={name} aria-pressed={xp===n} onClick={()=>setXp(n)}>{name}</button>)}
        </div>
        <p>Dag ett ger {fmt(day)} XP om simmaren använder all startenergi ({welcome}) och dagsenergi ({daily}) i Träningscenter. Nivåbonusarna sparas i exemplet.</p>
      </div>
    </div>
    <p>Alla behåller sin XP. Nivån kan ändras. Spelet ger bonus en gång för varje uppnådd nivå, även på befintliga konton. Färdigheter och utrustningskrav följer träningen som tidigare.</p>
    <StudioBar editor={editor} problem={problem}/>
  </section>
}
