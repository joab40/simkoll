import { stageNames } from '../shared/legends-levels.js'
import React,{useMemo,useState} from 'react'
import { eventLabel,eventCode,kmTime } from '../shared/legends-km-engine.js'
import { strategies } from '../shared/legends-pacing.js'
import { useLevelRules,usePublished } from './legends-studio-context.js'
import { lookupRecord } from './legends-arena/records.js'
import { openingLab,programmes,simulateCareers } from './legends-career-simulation.js'
import { Illustration } from './legends-illustration.jsx'
import { deferredPanel } from './deferred-panel.jsx'
import './legends-career-lab.css'

const Arena=deferredPanel(()=>import('./legends-arena.jsx'),'Laddar duellen…')
const nameOf=row=>row.swimmers[0].nickname.split(' · ')[0]
const colors=['#5af1ef','#ffbc62']
const gap=t=>(Math.abs(t)/100).toLocaleString('sv-SE',{minimumFractionDigits:2,maximumFractionDigits:2})+' s'
const at=n=>n?'Säsong '+n:'Vid start'

function LaneCard({row,index,profile,choose}){
  const {progress,swimmers,times,efforts}=row
  const endurance=progress.scores.find(s=>s.id==='endurance').value
  return <section className="cl-lane" style={{'--lane':colors[index]}}>
    <div className="cl-athlete">
      <Illustration model={swimmers[0].model} view="face"/>
      <label>{nameOf(row)} · Bana {row.lane}
        <select value={profile} onChange={e=>choose(e.target.value)}>
          {Object.entries(programmes).map(([k,p])=><option key={k} value={k}>{p.label}</option>)}
        </select>
      </label>
    </div>
    <div className="cl-clock"><b>{kmTime(row.total)}</b><span>Uthållighet <strong>{endurance}</strong></span></div>
    <div className="cl-metric"><span>Trötthet i mål</span><strong>{efforts[0].load} %</strong></div>
    <div className="cl-bar"><i style={{width:efforts[0].load+'%'}}/></div>
    {times.length>1&&<div className="cl-metric"><span>Första / sista längd</span><strong>{kmTime(times[0])} / {kmTime(times.at(-1))}</strong></div>}
  </section>
}

function Curves({lanes,records,season,change}){
  const horizon=lanes[0].length-1
  const values=[...lanes.flat().map(row=>row.total),...records.map(r=>r.total)]
  const low=Math.min(...values),high=Math.max(...values)
  const margin=Math.max(1,(high-low)*.1)
  const min=low-margin,span=high-low+2*margin
  const x=i=>100*i/horizon,y=t=>100*(t-min)/span
  const close=records.length===2&&Math.abs(y(records[0].total)-y(records[1].total))<9
  return <section className="cl-curves">
    <div className="cl-metric"><h3>Utveckling över tid</h3><span>↑ Snabbare</span></div>
    <div className="cl-plot" role="img" aria-label="Sluttider vid varje säsongsslut. Dra reglaget för att läsa av en säsong.">
      {[0,25,50,75,100].map(n=><div className="cl-grid" key={n} style={{top:n+'%'}}><span>{kmTime(Math.round(min+span*n/100))}</span></div>)}
      {records.map((r,i)=>{
        const offset=close?(records[0].total>=records[1].total?1:-1)*(i?-7:7):0
        return <div key={r.id} className="cl-line" style={{top:y(r.total)+'%',color:r.color}}><span style={{top:offset}}>{r.id}</span></div>
      })}
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
        {lanes.map((rows,i)=><polyline key={i} points={rows.map(r=>x(r.season)+','+y(r.total)).join(' ')}
          stroke={colors[i]} strokeWidth="3" strokeDasharray={i?'8 4':undefined} strokeLinejoin="round" fill="none" vectorEffect="non-scaling-stroke"/>)}
      </svg>
      <div className="cl-cursor" style={{left:x(season)+'%'}}>
        {lanes.map((rows,i)=><i key={i} style={{top:y(rows[season].total)+'%',background:colors[i]}}/>)}
      </div>
    </div>
    <div className="cl-slider">
      <input type="range" min="0" max={horizon} value={season} aria-label="Visa säsong" aria-valuetext={at(season)} onChange={e=>change(+e.target.value)}/>
      <div className="cl-metric"><span>Start</span><strong>{at(season)}</strong><span>{horizon} säsonger</span></div>
    </div>
  </section>
}

function Benchmarks({lanes,records,season}){
  return <section className="cl-targets">
    <h3>Rekordjakt</h3>
    <p>Första säsongen på rekordtid eller snabbare. Avståndet gäller vald säsong.</p>
    {!records.length&&<p>Rekord saknas för den här grenen och klassen.</p>}
    {records.map(record=><div key={record.id} className="cl-record">
      <strong style={{color:record.color}}>{record.label} · {kmTime(record.total)}</strong>
      {lanes.map((rows,i)=>{
        const first=rows.find(row=>row.total<=record.total)
        const delta=rows[season].total-record.total
        return <div key={i}><b style={{color:colors[i]}}>{nameOf(rows[season])}</b>
          <span>{first?at(first.season):'Ej nått'}</span>
          <span>{delta===0?'Lika':gap(delta)+(delta>0?' efter':' före')}</span>
        </div>
      })}
    </div>)}
  </section>
}

export default function CareerLab({settings=openingLab,onChange}){
  const [watch,toggle]=useState(false)
  const levels=useLevelRules()
  const config=usePublished('special')?.value
  const book=usePublished('records')?.value
  const techniques=usePublished('technique')?.value
  const {category,pool,season,horizon,profiles,plan,budget,weeks,code}=settings
  const {event,events,lanes}=useMemo(()=>simulateCareers({category,pool,horizon,profiles,plan,budget,weeks,code},config,levels),
    [category,pool,horizon,profiles,plan,budget,weeks,code,config,levels])
  const heat=useMemo(()=>({lanes:lanes.map(rows=>rows[season]),pool,event,laneCount:8,round:at(season),techniques,
    target:{id:'VR',category}}),[event,lanes,season,pool,techniques,category])
  const [a,b]=heat.lanes
  const names=heat.lanes.map(nameOf)
  const {level,rank,xp}=a.progress
  const records=['SR','VR'].map(id=>lookupRecord(pool+'-'+eventCode(event),category,id,book)).filter(Boolean)
  const change=delta=>onChange({...settings,...delta})
  const delta=a.total-b.total
  return <div className="cl-lab">
    <div className="cl-controls">
      <label>Gren<select value={eventCode(event)} onChange={e=>change({code:e.target.value})}>
        {events.map(e=><option key={eventCode(e)} value={eventCode(e)}>{eventLabel(e)}</option>)}
      </select></label>
      <label>Bassäng<select value={pool} onChange={e=>change({pool:+e.target.value,
        code:e.target.value==='50'&&code==='100-medley'?'200-medley':code})}>
        <option value="25">25 m</option><option value="50">50 m</option>
      </select></label>
      <label>Tävlingsklass<select value={category} onChange={e=>change({category:e.target.value})}>
        <option value="Dam">Tjejer</option><option value="Herr">Killar</option>
      </select></label>
      <label>Loppstrategi<select value={event.distance<100?'even':plan} disabled={event.distance<100} onChange={e=>change({plan:e.target.value})}>
        {Object.entries(strategies).map(([k,s])=><option key={k} value={k}>{s.label}</option>)}
      </select></label>
      <label>Säsonger<select value={horizon} onChange={e=>change({horizon:+e.target.value,season:+e.target.value})}>
        {[3,5,8,12,16,20].map(n=><option key={n}>{n}</option>)}
      </select></label>
      <label>Veckor / säsong<select value={weeks} onChange={e=>change({weeks:+e.target.value})}>
        {[24,32,40,44,48,52].map(n=><option key={n}>{n}</option>)}
      </select></label>
      <label>Energi / vecka<select value={budget} onChange={e=>change({budget:+e.target.value})}>
        {[25,50,75,100].map(n=><option key={n}>{n}</option>)}
      </select></label>
    </div>
    <div className="cl-summary" aria-live="polite">
      <div><small>{at(season)} · {eventLabel(event)}</small>
        <h3>{!delta?'Samma sluttid':names[delta>0?1:0]+' är '+gap(delta)+' snabbare'}</h3>
      </div>
      <span>{stageNames[a.progress.stage]} · Nivå {level} · {rank}<b>{xp.toLocaleString('sv-SE')} XP</b></span>
    </div>
    <div className="cl-lanes">{heat.lanes.map((row,i)=><LaneCard key={i} row={row} index={i} profile={profiles[i]}
      choose={id=>change({profiles:profiles.map((p,j)=>i===j?id:p)})}/>)}</div>
    <div className="cl-board">
      <Curves {...{lanes,records,season}} change={season=>change({season})}/>
      <Benchmarks {...{lanes,records,season}}/>
    </div>
    <div className="cl-actions">
      <button type="button" aria-expanded={watch} onClick={()=>toggle(!watch)}>{watch?'Stäng duellen':'▶ Se duellen i 3D'}</button>
      <button type="button" onClick={()=>{toggle(false);onChange(openingLab)}}>↺ Återställ</button>
    </div>
    {watch&&<Arena key={[category,pool,code,plan,season,...profiles,budget,weeks].join('-')} heat={heat}/>}
    <details>
      <summary>Så räknar vi i karriärtestet</summary>
      <p>Två fiktiva avatarer tränar lika många veckor med samma energibudget från Simkoll och använder all energi. Båda har vald gren som specialitet, samma tävlingsdräkt och neutral dagsform. Klassen styr grundtiden och jämförelserekorden. Justera tidsskillnaden under Nivåer & bonusar.</p>
      <p>En tredjedel av energin avsätts för hela rundor specialträning i grenen med klubbens publicerade regler. Vid vald säsong har båda gjort {a.rounds} rundor. Resten går till vanliga övningar med 1 Gainz per energi. Utrustningsbonusar och målbonusar ingår inte.</p>
      {profiles.map((id,i)=>{
        const {sprint=0,distance=0,technique,gym,land}=programmes[id].mix
        return <p key={i}><b>{names[i]}</b> · {sprint} % sprint · {distance} % distans · {technique} % teknik · {gym} % gym · {land} % landträning</p>
      })}
      <p>Tiderna beräknas av spelets tävlingsmotor. Testet påverkar inga spelkonton eller rekord.</p>
    </details>
  </div>
}
