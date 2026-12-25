import React,{useState} from 'react'
import { classes } from '../shared/legends-tour.js'
import { calendarPhase, defaultTour, seasons, shortDate, tourDay, tourError } from '../shared/legends-tour-season.js'
import { competitionRules,distancesByBand,feesFor } from '../shared/legends-competition.js'
import { StudioBar, useStudioEditor } from './legends-studio-editor.jsx'
import './legends-tour-studio.css'

export default function TourStudio({navigate}){
  const editor=useStudioEditor('tour',defaultTour)
  const {value,change}=editor
  const [season,choose]=useState(seasons.at(-1))
  const [selected,select]=useState('')
  const [today,simulate]=useState(tourDay)
  const {id,meets}=season
  const rules=value.seasons[id]
  const meet=meets.find(m=>m.id===selected)||meets.find(m=>m.end>=today)||meets.at(-1)
  const paused=rules.paused.includes(meet.id)
  const patch=(key,v,field)=>change({...value,seasons:{...value.seasons,[id]:{...rules,[key]:v}}},field||key)
  const phase=calendarPhase(meet,today,value)
  const problem=tourError(value)
  const count=meets.filter(m=>calendarPhase(m,today,value).canRace).length
  return <section className="sc-game tstudio">
    <header style={{'--hall':'url(/swim-tour/'+meet.venue+'.jpg)'}}>
      <div><small>SWIM LEGENDS · TRÄNARVY</small><h2>Sverigetouren</h2>
        <p>{meets.length} tävlingar · {count} öppna för start på testdatumet</p></div>
      <select aria-label="Redigera säsong" value={id} onChange={e=>{choose(seasons.find(s=>s.id===e.target.value));select('')}}>
        {seasons.slice().reverse().map(s=><option key={s.id} value={s.id}>{value.seasons[s.id].name}</option>)}
      </select>
    </header>
    <StudioBar editor={editor} problem={problem}/>
    <div className="ts-grid">
      <section>
        <h3>Säsong och anmälan</h3>
        <label>Namn <input maxLength={32} value={rules.name} onChange={e=>patch('name',e.target.value)}/></label>
        <label>Aktiv säsong <input type="checkbox" checked={rules.enabled} onChange={e=>patch('enabled',e.target.checked)}/></label>
        <label>Veckor före tävlingsveckan <input type="number" min="0" max="6" value={rules.notice} onChange={e=>patch('notice',+e.target.value)}/></label>
        <label>Extradagar efter sista speldag <input type="number" min="0" max="21" value={rules.grace} onChange={e=>patch('grace',+e.target.value)}/></label>
        <p>Anmälan öppnar på en måndag. {competitionRules(value).wholeWeek?'Loppen öppnar på måndagen i tävlingsveckan och går till och med söndag plus extradagar.':'Loppen följer tävlingens datum plus extradagar.'} Tre grenar per tävling, fri provsimning året runt.</p>
        <label>Spelrekord från <input type="date" value={value.recordsFrom} onChange={e=>change({...value,recordsFrom:e.target.value},'recordsFrom')}/></label>
        <p>Gäller alla grupper. Tomt datum visar en preliminär rekordlista för betatestet. Från premiären räknas bara lopp med bekräftat speldatum. Personliga resultat bevaras.</p>
        <h3>Belöningar i spelet</h3>
        <p>Ändra priser, tävlingsvecka och bonusar i Balansstudion under Tävlingar. Båda vyerna använder samma utkast.</p>
        {Object.entries(distancesByBand).map(([id,label])=>{
          const f=feesFor(rules)[id]
          return <p key={id}><b>{label}</b> · {f.energy} energi · +{f.gainz} Gainz · +{f.xp} XP</p>
        })}
        <label>Mynt per vecka · alla säsonger <input type="number" min="0" max="500" value={value.weeklyCoins} onChange={e=>change({...value,weeklyCoins:+e.target.value},'cap')}/></label>
        <div className="ts-prizes"><b>Nivå</b><b>Guld</b><b>Silver</b><b>Brons</b>
          {rules.prizes.map((row,i)=><React.Fragment key={i}><span>{classes[i]}</span>{row.map((n,j)=>
            <input key={j} aria-label={classes[i]+' plats '+(j+1)} type="number" min="0" max="100" value={n}
              onChange={e=>patch('prizes',rules.prizes.map((r,k)=>i===k?r.map((x,l)=>j===l?+e.target.value:x):r),'price'+i+j)}/>)}</React.Fragment>)}
        </div>
      </section>
      <section>
        <h3>Prova kalendern</h3>
        <select aria-label="Tävling" value={meet.id} onChange={e=>select(e.target.value)}>
          {meets.map(m=><option key={m.id} value={m.id}>{rules.paused.includes(m.id)?'Ⅱ ':''}{shortDate(m.start)} · {m.name}</option>)}
        </select>
        <label>Testdatum <input type="date" value={today} onChange={e=>{select(meet.id);simulate(e.target.value||tourDay())}}/></label>
        <div className="ts-preview" style={{'--hall':'url(/swim-tour/'+meet.venue+'.jpg)'}}>
          <strong>{phase.status}</strong><h2>{meet.name}</h2>
          <b>{meet.city} · {meet.pool} m · {classes[meet.level-1]}</b>
          <p>{phase.canRace?'Anmäl och tävla':phase.canPlan?'Anmäl och provsimma':'Bara provsimning'}</p>
        </div>
        <div className="ts-days">
          {[[phase.opens,'Anmälan'],[phase.prepare,'Måndag'],[meet.start,'Tävlingsdag'],[phase.closes,'Sista dag']].map(([d,label])=>
            <button type="button" key={label} aria-pressed={d===today} onClick={()=>{select(meet.id);simulate(d)}}>{label}<br/>{shortDate(d)}</button>)}
        </div>
        <label>Pausa denna tävling <input type="checkbox" checked={paused}
          onChange={()=>patch('paused',paused?rules.paused.filter(k=>k!==meet.id):[...rules.paused,meet.id])}/></label>
        <p>Förhandsvisningen använder utkastet. Testspelet använder publicerade regler och sparar bara lokalt.</p>
        <button type="button" className="sc-primary" onClick={()=>navigate('game',{date:today,meet:meet.id})}>Testa {shortDate(today)} i spelet →</button>
      </section>
    </div>
  </section>
}
