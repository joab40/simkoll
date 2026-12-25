import React,{useState} from 'react'
import { defaultEnergyRules,energyRulesError,energySources,weeklySources } from '../shared/legends-energy.js'
import { gameXp } from './legends-graphics/development.js'
import { StudioBar,useStudioEditor } from './legends-studio-editor.jsx'
import './legends-energy-studio.css'

const examples=[
  {name:'Första dagen',days:1,first:true,activities:[]},
  {name:'Vanlig vecka',days:7,activities:weeklySources},
  {name:'Vilovecka',days:7,activities:['recovery']},
]

function EnergyExample({rules}){
  const [example,choose]=useState(examples[0])
  const [selected,select]=useState(example.activities)
  const start=example.first?rules.welcome:0
  const daily=rules.daily*example.days
  const weekly=selected.reduce((sum,id)=>sum+rules[id],0)
  const total=start+daily+weekly
  const xp=gameXp(total).toLocaleString('sv-SE',{maximumFractionDigits:1})
  return <section className="eb-example">
    <div className="gr-label">Tränartest · Simulerat saldo</div>
    <h3>Hur långt räcker energin?</h3>
    <div className="eb-tabs">{examples.map(item=><button type="button" key={item.name} aria-pressed={example===item}
      onClick={()=>{choose(item);select(item.activities)}}>{item.name}</button>)}</div>
    <div className="eb-receipt" aria-live="polite">
      <strong>ϟ {total}</strong> energi
      <div className="eb-meter" aria-hidden="true">{[start,daily,weekly].map((n,i)=><i key={i} style={{flex:n}}/>)}</div>
      <div className="eb-split"><span>Start <b>{start}</b></span><span>{example.days===1?'Idag':'7 dagar'} <b>{daily}</b></span><span>Bonus <b>{weekly}</b></span></div>
      <div className="eb-convert">Om allt används <b>{total} Gainz · {xp} XP</b></div>
    </div>
    <p>Exemplet börjar på noll. Energi från träningspass och extra Gainz från utrustning tillkommer i spelet.</p>
    <h4>Testa aktiviteter i Simkoll</h4>
    {weeklySources.map(id=><label key={id}><input type="checkbox" checked={selected.includes(id)}
      onChange={e=>select(e.target.checked?[...selected,id]:selected.filter(k=>k!==id))}/>
      {energySources[id].label}<b>+{rules[id]}</b></label>)}
  </section>
}

export default function EnergyStudio(){
  const editor=useStudioEditor('energy',defaultEnergyRules)
  const {value,change,busy,live}=editor
  const problem=energyRulesError(value)
  function field(id){
    const {label,hint,max=25}=energySources[id]
    return <label className="eb-row" key={id}>
      <span>{label}<small id={'eb-'+id}>{hint}</small></span>
      <span><input type="number" step={1} min={0} max={max} inputMode="numeric" value={value[id]} aria-label={label}
        aria-describedby={'eb-'+id} disabled={busy} onChange={e=>change({...value,[id]:e.target.value===''?'':Number(e.target.value)},id)}/>
        {value[id]!==live[id]&&<small>I spel {live[id]}</small>}</span>
    </label>
  }
  return <section className="sc-game gr-studio eb-studio">
    <header>
      <div className="gr-label">Swim Legends · Tränarvy</div>
      <h2>Energibonusar</h2>
      <p>Ge alla en bra start och utrymme att spela även under viloveckor.</p>
    </header>
    <StudioBar editor={editor} problem={problem}/>
    <div className="gr-body">
      <div className="gr-columns">
        <section className="gr-list">
          <h3>Grundenergi</h3>
          <p>Välj 0 för att stänga av en bonus. Startenergi kan vara 0–100 och övriga belopp 0–25.</p>
          {field('welcome')}{field('daily')}
          <h3>Veckobonusar</h3>
          <p>En gång per aktivitet och vecka, måndag till söndag. För varje simmare räknas bara den egna profilen.</p>
          {weeklySources.map(field)}
        </section>
        {problem?<p>Kontrollera beloppen för att se exemplet.</p>:<EnergyExample rules={value}/>}
      </div>
      <p>Publicerade belopp gäller när spelet hämtar nya bonusar. Redan utdelade bonusar behålls. Vid ett uppehåll räknas dagsenergi för varje datum och tidigare veckobonusar med söndagens inställningar. All tid följer svensk kalender.</p>
    </div>
  </section>
}
