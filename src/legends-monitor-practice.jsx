import React from 'react'
import { practiceWeek, sprintKey, sprintStrokes } from '../shared/legends-practice.js'
import { groupProgress, practiceTrend } from '../shared/legends-monitor-practice.js'
import { strokeName } from '../shared/legends-player.js'
import { neutralStart, startTapEffect } from '../shared/legends-start.js'
import { Dashboard, value } from './legends-practice.jsx'
import { Illustration } from './legends-illustration.jsx'
import './legends-trials.css'
import './legends-monitor-practice.css'

const columns = { block:'Reaktionstid', fifteen:'15 m start', sprint:'25 m', glide:'Glidlängd' }
const labels = { up:'Framsteg', steady:'Stabilt', review:'Följ upp', waiting:'Fler försök behövs' }
const arrows = { up:'↗', steady:'≈', review:'↘', waiting:'·' }
const stamp = new Intl.DateTimeFormat('sv-SE',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit',timeZone:'Europe/Stockholm'})

export function demoProgress(people) {
  const now = Math.floor(Date.now()/1000), week = practiceWeek()
  return people.map((p,i)=>{
    if(i===7)return p
    const results = {}
    let attempts=0, bests=0
    const keys = ['reaction','fifteen','glide',...sprintStrokes.flatMap(s=>[sprintKey(s,false),sprintKey(s,true)])]
    keys.forEach((key,j)=>{
      const base = [255,831,545][j] || 1540+24*j
      const factor = [-1,0,1,-1,0][(i+j)%5]
      if(j>=3 && ![3,9,10,3+i%8].includes(j))return
      const n = i===8 ? 0 : (i+j)%7===5 ? 6 : 20
      if(!n)return
      const recent = Array.from({length:n},(_,k)=>{
        const wobble = Math.round(Math.sin(k*(k+3.1)+i+j)*base*.019)
        return [now-i*1200-j*1800-k*103000, Math.round(base*(1+factor*(10-k)*.009)+wobble)]
      })
      const better = key==='glide'?Math.max:Math.min
      let best = null
      for(const [time,score] of [...recent].reverse()){
        const next = best==null ? score : better(best,score)
        if(practiceWeek(time*1000)===week){
          attempts++
          if(best!=null && next!==best)bests++
        }
        best=next
      }
      results[key]={count:n,best,recent}
      if(key==='reaction'){
        const times=recent.map(([time,ms])=>[time,neutralStart(.5)+startTapEffect(ms),'launch'])
        results.block={count:n,best:Math.min(...times.map(p=>p[1])),recent:times}
      }
    })
    return {...p,sharesPractice:true,training:{week,results,attempts,bests}}
  })
}

function Sparkline({recent,metric}){
  const values = recent.map(p=>p[1]).reverse()
  if(values.length<2)return null
  const min = Math.min(...values), span = Math.max(...values)-min
  return <svg viewBox="0 0 84 24" aria-hidden="true">
    <polyline fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round"
      points={values.map((n,i)=>[2+i*80/(values.length-1),span?12+(metric==='glide'?-1:1)*((n-min)/span-.5)*18:12].join(',')).join(' ')}/>
  </svg>
}

function Cell({person,metric,series,inspect}){
  const {status,change,average,latest} = practiceTrend(metric,series)
  const n = series?.recent.length || 0
  const summary = !n ? 'Inga försök' : change==null ? n+' av 10 försök' : labels[status]+' · '+value(metric,Math.abs(change))
  return <button type="button" className="lm-cell" data-trend={status} onClick={inspect}
    aria-label={[person.nickname,columns[metric],value(metric,average??latest),summary,'Öppna kurva'].join(' · ')}>
    <small>{columns[metric]}</small>
    <strong>{average==null ? 'Senast' : 'Snitt'} {value(metric,average??latest)}</strong>
    <span><b>{arrows[status]} {change==null?summary:value(metric,Math.abs(change))}</b>
      {n>0&&<Sparkline recent={series.recent} metric={metric}/>}</span>
  </button>
}

function Overview({people,names,open,sprint,chooseSprint}){
  const {stroke,calm}=sprint
  const {active,attempts,bests,improved,comparable,shared} = groupProgress(people.map(p=>p.training))
  return <>
    <div className="lm-summary">
      {[[active+' / '+shared,'Tränat i veckan','av de som delar'],[attempts,'Försök','den här veckan'],
        [bests,'Försök med nytt bästa','den här veckan'],[improved+' / '+comparable,'Förbättrat snitt','av de med två serier']].map(([n,title,caption])=>
        <div key={title}><span>{title}</span><strong>{n}</strong><small>{caption}</small></div>)}
    </div>
    <div className="lm-board">
      <div className="lc-line">
        <div><h3>Utveckling per simmare</h3><p>Välj ett värde för att se kurvan.</p></div>
        <div className="lc-line">
          <label>25 m<select value={stroke} onChange={e=>chooseSprint({stroke:e.target.value,calm})}>
            {sprintStrokes.map(key=><option key={key} value={key}>{strokeName(key)}</option>)}
          </select></label>
          <label>Tempo<select value={String(calm)} onChange={e=>chooseSprint({stroke,calm:e.target.value==='true'})}>
            <option value="false">Normalt</option><option value="true">Lugnare</option>
          </select></label>
        </div>
      </div>
      <div className="lm-key">{Object.entries(labels).map(([key,title])=><b key={key} data-trend={key}>{arrows[key]} {title}</b>)}</div>
      <p>Senaste fem mot föregående fem. Upp till 1 % skillnad visas som stabilt. Uppåtpil betyder snabbare tid eller längre glid.</p>
      <div className="lm-row lm-head"><span>Simmare</span>{Object.values(columns).map(title=><span key={title}>{title}</span>)}</div>
      {people.map(p=><div key={p.id} className="lm-row">
        <button type="button" className="lm-who" onClick={()=>open(p)}><span className="lm-face"><Illustration model={p.model} view="face"/></span>
          <span>{p.nickname}<small>{names.get(p.profileId) || strokeName(p.model.favoriteStroke)}</small></span></button>
        {Object.keys(columns).map(metric=><Cell key={metric} person={p} metric={metric}
          series={p.training.results[metric==='sprint'?sprintKey(stroke,calm):metric]}
          inspect={()=>open(p,{metric,stroke,calm})}/>)}
      </div>)}
    </div>
    <p>Reaktionstiden går från signalen tills avataren lämnar pallen. Öppna simmarens kurvor för att se trycktiden. Veckan börjar på måndag, svensk tid. Första försöket sätter utgångsvärdet. En start på 15 m räknas en gång även om flera resultat förbättras. Förbättrat snitt gäller minst en kurva, även över veckogränser.</p>
  </>
}

export function TrainingMonitor({people,cards,names,overview,selected,open,busy,back,sprint,chooseSprint}){
  const week = practiceWeek()
  const sharing = people.filter(p=>p.sharesPractice)
  const ready = sharing.map(p=>({...p,training:p.training||cards[p.id]?.training})).filter(p=>p.training?.week===week)
  // Avoid switching swimmers as parallel requests complete out of order.
  const current = selected ? ready.find(p=>p.id===selected.id) : busy ? ready.find(p=>p.id===sharing[0]?.id) : ready[0]
  const latest = current && Math.max(0,...Object.values(current.training.results).map(series=>series.recent[0]?.[0] || 0))
  const missing = sharing.length-ready.length
  return <>
    <div className="lm-disclosure">
      <span>{sharing.length} av {people.length} i urvalet delar träningsresultat via Klubbrummet.</span>
      {missing>0&&<span role="status">{busy?'Hämtar kurvor…':'Saknar aktuella svar för '+missing+' simmare. Prova Hämta igen.'}</span>}
    </div>
    {!ready.length ? <p className="lc-note">{busy&&sharing.length?'Hämtar träningsresultat…':!people.length?'Inga spelare i urvalet.':'Här visas bara spelträning som simmarna själva har valt att dela.'}</p> :
      overview ? <Overview people={ready} names={names} open={open} sprint={sprint} chooseSprint={chooseSprint}/> :
      <>
        <div className="lm-profile">
          {current&&<span className="lm-face"><Illustration model={current.model} view="face"/></span>}
          <div>
            <label>Simmare<select value={current?.id||''} onChange={e=>open(ready.find(p=>p.id===e.target.value))}>
              {!current&&<option value="">Välj simmare</option>}
              {ready.map(p=><option key={p.id} value={p.id}>{p.nickname}{names.get(p.profileId)?' · '+names.get(p.profileId):''}</option>)}
            </select></label>
            {current&&<p>{latest?'Senaste försök '+stamp.format(latest*1000):'Inga försök ännu'} · {current.training.attempts} försök i veckan</p>}
          </div>
          <button type="button" onClick={back}>Gruppöversikt →</button>
        </div>
        {current?<Dashboard key={current.id+JSON.stringify(selected?.initial)} results={current.training.results} initial={selected?.initial}/>:
          <p role="status">{busy?'Hämtar resultat…':'Simmarens resultat är inte tillgängliga i urvalet.'}</p>}
      </>}
  </>
}
