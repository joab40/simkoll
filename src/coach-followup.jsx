import React, { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { apiRequest } from './api-request.js'
import { AsyncButton } from './async-button.jsx'
import { CoachTitle } from './module-help.jsx'
import { UNASSIGNED } from '../shared/coach-group-filter.js'
import { moduleAllowsGroup } from '../shared/club-modules.js'
import { stockholmActivityDay } from '../shared/activity-streak.js'
import { attendanceBand, followupActions, followupPeriod, followupTabs, followupTrendMonths, followupTrends,
  changeText, goalStatuses, monthLabel, percentText, targetText, swimmerFollowupRange } from '../shared/coach-followup.js'
import { attendanceNote, groupNames, selectionLabel, periodLabel, exportFollowup, followupSheets } from './followup-export.js'
import './coach-followup.css'

const endpoint = '/api/weekly-report?report=followup'
const dateLabel = value => value ? new Date(value+'T12:00Z').toLocaleDateString('sv-SE',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'}) : '–'
const bands = {low:'Under 70 %',medium:'70–89 %',near:'90–99 %',met:'100 % eller mer',none:'Inget mål eller ledigt'}

function Name({person,groups,onOpenSwimmer}) {
  return <div className="fu-name">{onOpenSwimmer
    ? <button type="button" aria-label={'Öppna simmarkort för '+person.name} onClick={()=>onOpenSwimmer(person.id)}>{person.name} <span aria-hidden="true">↗</span></button>
    : <strong>{person.name}</strong>}<small>{groups.get(person.group)}</small></div>
}

function MonthDetail({person,cell,label,canGoals,onOpenGoal}) {
  return <section className="fu-details" aria-live="polite">
    <strong>{person.name} · {label}</strong>
    <div>{cell.target ? cell.completed+' genomförda simpass · mål '+targetText(cell.target)+' pass · '+percentText(cell.percent).replace(' ','\u00a0') : 'Ingen jämförelse för perioden'}</div>
    {(cell.restDays>0 || cell.withoutGoal>0) && <small>{[
      cell.restDays>0 && cell.restDays+' dagar med Vila / ledigt',
      cell.withoutGoal>0 && cell.withoutGoal+' övriga dagar utan simmål',
    ].filter(Boolean).join(' · ')} utanför beräkningen</small>}
    {canGoals && <div className="fu-linked"><b>Aktuella utvecklingsmål</b>
      {person.goals.filter(g=>g.status!=='complete').map(g=><button type="button" className="fu-link" key={g.id}
        onClick={()=>onOpenGoal(person.id,g.id)}>{g.title} · {goalStatuses[g.status]} →</button>)}
      {!person.goals.some(g=>g.status!=='complete') && <small>Inga pågående mål.</small>}
    </div>}
  </section>
}

function Attendance({data,groups,onOpenSwimmer,onOpenGoal}) {
  const [picked,setPicked]=useState(null)
  const grid=useRef(null)
  useLayoutEffect(()=>{
    // Start at the most recent month and total, keeping the names pinned.
    grid.current.scrollLeft=grid.current.scrollWidth
  },[data])
  const columns = [...data.months,'total']
  const label = key => key==='total' ? 'Period' : monthLabel(key)
  const cellFor = (p,key) => key==='total' ? p.total : p.months[key]
  return <>
    <div className="fu-title"><h2>Närvaro mot simmål</h2><small>{periodLabel(data)}</small></div>
    <p className="fu-sub">Tryck på en siffra för att se pass och mål. <span className="fu-swipe" hidden={data.months.length<3}>Svep i tabellen för att se tidigare månader.</span></p>
    <div ref={grid} className="fu-grid" role="region" aria-label="Månadsvis närvaro" tabIndex={0}>
      <table style={{'--columns':columns.length}}><thead><tr><th scope="col">Simmare</th>{columns.map(key=><th key={key} scope="col">{label(key)}</th>)}</tr></thead>
        <tbody>{data.rows.map(person=>{
          const selected=picked?.id===person.id && picked.key
          return <React.Fragment key={person.id}>
            <tr><th scope="row"><Name {...{person,groups,onOpenSwimmer}} /></th>
              {columns.map(key=>{
                const cell=cellFor(person,key)
                const active=selected===key
                return <td key={key}><button type="button" data-band={attendanceBand(cell.percent)} aria-expanded={active}
                  aria-label={[person.name,label(key),cell.percent==null?'Inget mål eller ledigt':percentText(cell.percent)].join(' · ')}
                  onClick={()=>setPicked(active ? null : {id:person.id,key})}>{percentText(cell.percent)}</button></td>
              })}
            </tr>
            {selected && <tr className="fu-expanded"><td colSpan={columns.length+1}>
              <MonthDetail person={person} cell={cellFor(person,selected)} label={label(selected)} canGoals={data.canGoals} onOpenGoal={onOpenGoal}/>
            </td></tr>}
          </React.Fragment>
        })}</tbody>
      </table>
    </div>
    <div className="fu-legend">{Object.entries(bands).map(([key,title])=><span key={key}><i data-band={key}/>{title}</span>)}</div>
    <details className="fu-method"><summary>Så räknas närvaron</summary><p>{attendanceNote} Varje måldag ger en sjundedel av veckomålet. Vi räknar varje simpass en gång, enligt Veckan. Extrapass kan ge mer än 100 %. Ett streck betyder att jämförelse saknas. Pågående månad räknas till och med idag.</p></details>
  </>
}

function Trends({data,groups,onOpenSwimmer}) {
  const [from,to] = followupTrendMonths(data)
  if (!to) return <p className="fu-empty">Välj minst två avslutade månader för att jämföra närvaron.</p>
  return <>
    <div className="fu-title"><h2>Förändring i närvaro</h2><small>{monthLabel(from)} → {monthLabel(to)}</small></div>
    <p className="fu-sub">De två senaste avslutade månaderna i urvalet. Skillnaden visas i procentenheter (pp).</p>
    {followupTrends(data).map(({person,first,last,change})=><div key={person.id} className="fu-entry fu-trend">
      <Name {...{person,groups,onOpenSwimmer}} />
      <div className="fu-compare">{percentText(first)} → {percentText(last)}</div>
      <b className="fu-delta" data-up={change>0} data-down={change<0}>{change==null?'Saknar jämförelse':changeText(change)}</b>
    </div>)}
  </>
}

function Goals({data,groups,onOpenSwimmer,onOpenGoal}) {
  return <>
    <div className="fu-title"><h2>Utvecklingsmål</h2><small>Aktuell status · {dateLabel(data.today)}</small></div>
    {data.rows.map(person=><div className="fu-entry" key={person.id}>
      <Name {...{person,groups,onOpenSwimmer}} />
      <div>{!person.goals.length ? <small>Inga utvecklingsmål</small> : person.goals.map(g=><article key={g.id}>
        <div className="fu-title"><button type="button" className="fu-link" onClick={()=>onOpenGoal(person.id,g.id)}>{g.title} →</button>
          <b className="fu-status">{goalStatuses[g.status]}</b></div>
        {g.step && <p><b>Nästa steg</b> · {g.step}</p>}
        <small>Måldatum {dateLabel(g.target)} · Uppdaterat {dateLabel(g.updated)}</small>
      </article>)}</div>
    </div>)}
  </>
}

function Actions({data,groups,onOpenSwimmer,onOpenGoal,onOpenTalk,actions}) {
  return <>
    <div className="fu-title"><h2>Att följa upp</h2><small>Aktuell lista · {dateLabel(data.today)}</small></div>
    <p className="fu-sub">{data.canGoals && 'Aktiva eller planerade mål med passerat måldatum, högst 14 dagar kvar eller minst 30 dagar utan uppdatering. '}
      {data.canTalks && 'Bokade utvecklingssamtal och uppföljningar.'}</p>
    {!actions.length && <p className="fu-empty">Inget att följa upp just nu.</p>}
    {actions.map(({person,goal,reason,date,talk,stale})=><div className="fu-entry" key={goal ? 'goal-'+goal.id : 'talk-'+talk.id}>
      <Name {...{person,groups,onOpenSwimmer}}/>
      <div><small>{reason} · {stale && 'Senast uppdaterat '}{dateLabel(date)}</small>
      <button type="button" className="fu-link" onClick={()=>goal ? onOpenGoal(person.id,goal.id) : onOpenTalk(person.id,talk.id)}>
        {goal ? goal.title : 'Öppna utvecklingssamtal'} →</button></div>
    </div>)}
  </>
}

function PrintTables({data}) {
  return createPortal(<div className="fu-print">
    <h1>Simkoll · Uppföljning</h1>
    <p>{selectionLabel(data)} · {periodLabel(data)} · Aktuell status {data.today}</p><p>{attendanceNote}</p>
    {followupSheets(data).map(({name,columns,rows,percent})=><section key={name}>
      <table><thead><tr><th colSpan={columns.length}>{name}</th></tr>
      <tr>{columns.map(label=><th key={label}>{label}</th>)}</tr></thead><tbody>
        {rows.map((row,i)=><tr key={i}>{row.map((v,j)=>{
          const ratio=percent.includes(j)
          const value=v==null ? null : ratio ? Math.round(v*100) : v
          return <td key={j} data-band={ratio ? attendanceBand(value) : undefined}>
            {ratio ? percentText(value) : columns[j]==='Simmål' && value!=null ? targetText(value) : value ?? '–'}
          </td>
        })}</tr>)}
      </tbody></table>
    </section>)}
  </div>,document.body)
}

function Overview({data,...links}) {
  const [view,setView]=useState('attendance')
  const [printing,setPrinting]=useState(false)
  const actions=followupActions(data)
  const groups=groupNames(data)
  const props={data,groups,...links}
  useEffect(()=>{
    if (!printing) return
    const reset=()=>setPrinting(false)
    window.addEventListener('afterprint',reset)
    const frame=requestAnimationFrame(()=>window.print())
    return ()=>{cancelAnimationFrame(frame); window.removeEventListener('afterprint',reset)}
  },[printing])
  return <section className="fu-panel">
    <div className="fu-tools">
      <div className="fu-tabs" role="group" aria-label="Vy för uppföljning">
        {Object.entries(followupTabs).map(([key,title])=>{
          if ((key==='goals' && !data.canGoals) || (key==='actions' && !data.canGoals && !data.canTalks)) return null
          return <button type="button" key={key} aria-pressed={key===view} onClick={()=>setView(key)}>{title}
            {key==='actions' && actions.length>0 && <span>{actions.length}</span>}</button>
        })}
      </div>
      <div className="fu-export"><small>Alla flikar</small>
        <AsyncButton className="secondary-button" pendingLabel="Exporterar…" onClick={()=>exportFollowup(data)}>Excel</AsyncButton>
        <button type="button" className="secondary-button" onClick={()=>setPrinting(true)}>Skriv ut / PDF</button>
      </div>
    </div>
    {view==='attendance' && <Attendance {...props}/>}
    {view==='trends' && <Trends {...props}/>}
    {view==='goals' && <Goals {...props}/>}
    {view==='actions' && <Actions {...props} actions={actions}/>}
    {printing && <PrintTables data={data}/>}
  </section>
}

function useFollowup(code, request, body, problem, revision=0) {
  const [reload,setReload]=useState(0)
  const [result,setResult]=useState(null)
  const key=JSON.stringify([body,code,reload,revision])
  useEffect(()=>{
    if (problem) return
    const controller=new AbortController()
    request(endpoint,code,{method:'POST',headers:{'Content-Type':'application/json'},body,signal:controller.signal})
      .then(data=>{if(!controller.signal.aborted)setResult({key,data})})
      .catch(error=>{if(!controller.signal.aborted)setResult({key,error:error.message})})
    return ()=>controller.abort()
  },[request,key,body,code,problem])
  const {data,error}=!problem && result?.key===key ? result : {}
  const busy=!problem&&!data&&!error
  return {data,error,busy,retry:()=>setReload(n=>n+1)}
}

export default function CoachFollowup({code,selection,setting,request=apiRequest,...links}) {
  const today=stockholmActivityDay()
  const [from,setFrom]=useState(today.slice(0,4)+'-01')
  const [to,setTo]=useState(today.slice(0,7))
  const groupIds = selection===null ? null : (selection===UNASSIGNED ? [UNASSIGNED] : selection).filter(id=>moduleAllowsGroup(setting,id))
  const body=JSON.stringify({groupIds,from,to,goals:!!links.onOpenGoal,talks:!!links.onOpenTalk})
  const problem=groupIds?.length===0 ? 'Välj en grupp där Uppföljning är aktiverat.' :
    !followupPeriod(from,to,today) ? 'Välj en sammanhängande period på högst tolv månader fram till idag.' : ''
  const {data,error,busy,retry}=useFollowup(code,request,body,problem)
  return <section className="coach-followup">
    <header className="coach-module-heading">
      <div><CoachTitle moduleKey="followup" />
        <div className="fu-dates">
          <label>Från<input type="month" value={from} max={today.slice(0,7)} onChange={e=>setFrom(e.target.value)}/></label>
          <label>Till<input type="month" value={to} max={today.slice(0,7)} onChange={e=>setTo(e.target.value)}/></label>
          <button type="button" className="secondary-button" disabled={busy||!!problem} aria-busy={busy}
            onClick={retry}>{busy?'Hämtar…':'Uppdatera'}</button>
        </div>
        {data?.rows.length>0 && <small>{selectionLabel(data)}</small>}
      </div>
      {data && <div className="coach-day-stats">
        <div><strong>{data.rows.length}</strong>simmare</div>
        <div><strong>{data.rows.filter(p=>p.total.target>0).length}</strong>med simmål</div>
      </div>}
    </header>
    {busy && <p className="fu-empty" role="status">Hämtar uppföljning…</p>}
    {problem && <p className="fu-empty" role="status">{problem}</p>}
    {error && <p className="fu-empty" role="alert">{error} <button type="button" className="secondary-button" onClick={retry}>Försök igen</button></p>}
    {data?.warnings?.length>0 && <p className="fu-empty" role="status">
      Närvaron är hämtad. {data.warnings.join(' ')} De uppgifterna saknas även i exporten.{' '}
      <button type="button" className="secondary-button" onClick={retry}>Försök igen</button>
    </p>}
    {data && (data.rows.length ? <Overview data={data} {...links}/> : <p className="fu-empty">Inga aktiva simmare i urvalet.</p>)}
  </section>
}

const fullMonth = new Intl.DateTimeFormat('sv-SE',{month:'long',year:'numeric',timeZone:'UTC'})
const monthName = month => fullMonth.format(new Date(month+'-01T12:00Z'))

function goalSummary(cell) {
  if (cell.target) return cell.completed+' av '+targetText(cell.target)+' pass'
  if (cell.restDays && !cell.withoutGoal) return 'Vila / ledigt'
  return 'Simmål saknas'
}

function MonthlyResult({label,cell}) {
  const details = [cell.restDays > 0 && cell.restDays+' d ledigt', cell.withoutGoal > 0 && cell.withoutGoal+' d utan mål']
    .filter(Boolean).join(' · ')
  return <div className="sf-row">
    <span>{label}{cell.target>0 && details && <small>{details}</small>}</span>
    <span>{goalSummary(cell)}</span>
    <b data-band={attendanceBand(cell.percent)}>{percentText(cell.percent)}</b>
  </div>
}

export function SwimmerFollowup({code,profileId,group,revision,request=apiRequest}) {
  const today=stockholmActivityDay()
  const [previous,setPrevious]=useState(0)
  const {from,to}=swimmerFollowupRange(today,previous)
  const body=JSON.stringify({from,to,profileId,groupIds:[group],goals:false,talks:false})
  const {data,error,busy,retry}=useFollowup(code,request,body,'',revision)
  const person=data?.rows.find(row=>row.id===profileId)
  const latest=person?.months[to]
  return <details className="swimmer-followup">
    <summary>
      <span><strong>Uppföljning · simmål</strong>
        <small>{busy ? 'Hämtar närvaro…' : latest
          ? (previous ? monthName(to) : monthName(to)+' hittills')+' · '+goalSummary(latest)
          : 'Kunde inte visa närvaro'}</small>
      </span>
      {latest && <b data-band={attendanceBand(latest.percent)}>{percentText(latest.percent)}</b>}
    </summary>
    <div className="sf-content">
      <div className="sf-period">
        <button type="button" aria-label="Föregående tolv månader" disabled={busy || from==='2000-01'} onClick={()=>setPrevious(n=>n+1)}>←</button>
        <strong aria-live="polite">{monthLabel(from)} – {monthLabel(to)}</strong>
        <button type="button" aria-label="Nästa tolv månader" disabled={busy || !previous} onClick={()=>setPrevious(n=>n-1)}>→</button>
      </div>
      {busy ? <p role="status">Hämtar närvaro…</p> : error || !person ? <p role="alert">
        {error || 'Simmaren kunde inte hittas i urvalet.'} <button type="button" className="secondary-button" onClick={retry}>Försök igen</button>
      </p> : <>
        <MonthlyResult label="Hela perioden" cell={person.total}/>
        {data.months.slice().reverse().map(month=><MonthlyResult key={month}
          label={monthName(month)+(month===today.slice(0,7)?' hittills':'')} cell={person.months[month]}/>)}
        <p>Varje dag motsvarar en sjundedel av veckomålet. Vi räknar till och med idag och hoppar över dagar utan mål och lediga veckor i nuvarande grupp. Extrapass kan ge över 100 %.</p>
      </>}
    </div>
  </details>
}
