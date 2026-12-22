import React,{useEffect,useMemo,useRef,useState} from 'react'
import { clubColors } from '../shared/legends-club.js'
import { strokeForLeg } from './legends-relay.js'
import { strokeName } from '../shared/legends-player.js'
import { checkedGoals,discipline,formatLabel,goalLabels,goalMetrics,goalTime,groupResults,
  lineupNote,parseGoal,relayValue,seriesKey } from '../shared/legends-relay-history.js'
import { teamBadges } from './legends-team-badges.js'
import { Illustration } from './legends-illustration.jsx'
import { deferredPanel } from './deferred-panel.jsx'
import './legends-relay-intro.css'
import './legends-relay-history.css'

const Compare=deferredPanel(()=>import('./legends-relay-comparison.jsx'),'Öppnar arenan…')
const date=row=>new Date(row.date+'T12:00Z').toLocaleDateString('sv-SE',{day:'numeric',month:'short',timeZone:'UTC'}).replace('.','')
const label=r=>[r.date,r.title,r.round].join(' · ')
const delta=n=>(n<0?'−':n>0?'+':'')+goalTime(Math.abs(n))+' s'
const direction=n=>n<0?'shorter':n>0?'longer':'same'
const best=(rows,key)=>Math.min(...rows.map(r=>relayValue(r,key)))
const format=(n,metric)=>goalTime(n,metric)+(metric==='total'?'':' s')
const spreadText='Skillnaden mellan lagets kortaste och längsta växling.'

function Squad({row,people,demo}){
  const {team}=row
  return <div className="lh-squad">
    <div><small>{demo?'Övningsläge · ':''}{row.kind==='km'?'KM':'Klubbrummet'} · Lagets utveckling</small>
      <h3><svg viewBox="0 0 32 30" aria-hidden="true"><path d={teamBadges[team.crest]}/></svg>{team.name}</h3>
      <span>{formatLabel(row)}</span>
    </div>
    <ol>{team.ids.map((id,i)=>{
      const p=people.get(id)
      return <li key={id}><div><Illustration model={p.model} view="face"/><b>{i+1}</b></div>
        <strong>{p.nickname}</strong></li>
    })}</ol>
  </div>
}

function Trend({rows,metric,select,title,reference,target,skipped}){
  const values=rows.map(r=>relayValue(r,metric))
  const latest=values.at(-1),diff=reference?latest-relayValue(reference,metric):0
  const scale=target==null?values:[...values,target]
  const low=Math.min(...scale),range=Math.max(...scale)-low
  const height=n=>range?76-49*(n-low)/range:55
  const gap=100/rows.length
  const points=values.map((n,i)=>[gap*(i+.5),height(n)])
  const xy=points.map(p=>p.join(',')).join(' ')
  const sameDay=reference?.date===rows.at(-1).date
  return <div className="lh-trend">
    <div className="lh-reading" aria-live="polite">
      <div><small>{title}</small><b>{format(latest,metric)}</b></div>
      {rows.length>1&&<span data-direction={direction(diff)}>{diff===0?'Samma tid som ':
        goalTime(Math.abs(diff))+' s'+(diff<0?' kortare än ':' längre än ')}{sameDay?'jämförelseloppet':date(reference)}</span>}
    </div>
    {target!=null&&<div className="lh-guide">Lagmål · {format(target,metric)}</div>}
    {rows.length<2?<div className="lh-first">Det här är första loppet med den här uppställningen. Välj ett senare lopp när det finns fler resultat.</div>:
      <div className="lh-plot" role="group" aria-label="Välj ett tidigare lopp i kurvan">
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          <path d="M0 25H100M0 55H100M0 85H100" fill="none" stroke="#255074" strokeDasharray="3 5" vectorEffect="non-scaling-stroke"/>
          <polygon points={points[0][0]+',100 '+xy+' '+points.at(-1)[0]+',100'} fill="var(--lr-accent)" opacity=".08"/>
          {target!=null&&<path d={'M0 '+height(target)+'H100'} stroke="#73f5c2" strokeDasharray="6 5" vectorEffect="non-scaling-stroke" strokeWidth="1.5"/>}
          {skipped&&<polyline points={points.slice(0,2).join(' ')} fill="none" stroke="var(--lr-accent)" vectorEffect="non-scaling-stroke" strokeWidth="2" strokeDasharray="4 5"/>}
          <polyline points={skipped?points.slice(1).join(' '):xy} fill="none" stroke="var(--lr-accent)" vectorEffect="non-scaling-stroke" strokeWidth="2.5" strokeLinejoin="round"/>
        </svg>
        {rows.map((r,i)=>{
          const current=i===rows.length-1
          return <button type="button" key={r.key} disabled={current} aria-pressed={!current&&reference===r}
            aria-label={label(r)+' · '+format(values[i],metric)} title={label(r)}
            style={{'--y':points[i][1]+'%'}} onClick={()=>select(i)}>
            <b>{goalTime(values[i],metric)}</b><i/><span>{date(r)}</span>
          </button>
        })}
      </div>}
  </div>
}

function Goals({row,stored,coach,request,onSaved,reload,error}){
  const [values,setValues]=useState(null)
  const [busy,setBusy]=useState(false)
  const [warn,setWarn]=useState('')
  const [note,setNote]=useState('')
  const {targets={},revision=0}=stored||{}
  const metrics=goalMetrics(row)
  function edit(){
    setWarn('');setNote('')
    setValues(Object.fromEntries(metrics.map(m=>[m,targets[m]==null?'':goalTime(targets[m],m)])))
  }
  async function submit(e){
    e.preventDefault()
    if(busy)return
    setWarn('')
    setBusy(true)
    try{
      const input={}
      for(const m of metrics)if(values[m].trim())input[m]=parseGoal(values[m])
      checkedGoals(row,input)
      if(!Object.keys(input).length&&!Object.keys(targets).length)throw new Error('Fyll i minst ett mål för laget.')
      if(!Object.keys(input).length&&Object.keys(targets).length&&!window.confirm('Ta bort lagets gemensamma mål?'))return
      const updated=await request({action:'km-goal',resultKey:row.key,revision,targets:input})
      onSaved(updated)
      setValues(null)
      setNote(Object.keys(input).length?'Lagmålen är sparade.':'Lagmålen är rensade.')
    }catch(err){setWarn(err.message||'Kunde inte spara lagets mål.')}
    finally{setBusy(false)}
  }
  return <div className="lh-goals">
    <small>Gemensamt fokus</small>
    <div className="lh-heading"><h3>Lagets mål</h3>
      {coach&&!values&&!error&&<button type="button" onClick={edit}>{Object.keys(targets).length?'Ändra mål':'+ Sätt mål'}</button>}</div>
    {error?<div className="lh-note" role="status">{error} <button type="button" onClick={reload}>Försök igen</button></div>:
      values?<form onSubmit={submit}>
        <p>Ange den tid ni vill klara tillsammans. Lämna fältet tomt för att ta bort ett mål.</p>
        {metrics.map(m=><label key={m}>
          <span>{m==='spread'?'Största skillnad':goalLabels[m]}<small>{m==='spread'?spreadText:m==='total'?'Minuter och sekunder':'Tre byten i sekunder'}</small></span>
          <input type="text" inputMode={m==='total'?'text':'decimal'} value={values[m]} maxLength={8}
            placeholder={goalTime(relayValue(row,m),m)} disabled={busy}
            onChange={e=>setValues({...values,[m]:e.target.value})}/>
        </label>)}
        {warn&&<div role="alert">{warn} {warn.includes('ändrats')&&<button type="button" onClick={reload}>Hämta igen</button>}</div>}
        <div className="lh-buttons"><button type="submit" className="lh-gold" disabled={busy}>{busy?'Sparar…':'Spara lagmål'}</button>
          <button type="button" disabled={busy} onClick={()=>setValues(null)}>Avbryt</button></div>
      </form>:<>
        {!Object.keys(targets).length?<p>{coach?'Sätt ett gemensamt mål för nästa lopp med den här uppställningen.':'Här ser ni lagets mål när tränaren har sparat dem.'}</p>:
          <><p>Senaste loppet · {row.date}</p>
          {metrics.filter(m=>targets[m]!=null).map(m=>{
            const n=relayValue(row,m),diff=n-targets[m]
            return <div className="lh-target" key={m}>
              <span>{m==='spread'?'Största skillnad':goalLabels[m]}</span>
              <div><b>{format(n,m)}</b> <span>mål ≤ {format(targets[m],m)}</span></div>
              <strong data-direction={diff<=0?'shorter':'same'}>{diff<=0?'✓ Målet nått':goalTime(diff)+' s kvar'}</strong>
            </div>
          })}</>}
        {note&&<p role="status">{note}</p>}
      </>}
  </div>
}

function Insights({current,before,rows,show}){
  let summary='Första resultatet för laget i den här serien.'
  if(before){
    const metric=current.changes?'exchange':'total'
    const diff=relayValue(current,metric)-relayValue(before,metric)
    const subject=current.changes?'De tre växlingarna tog tillsammans':'Lagets fyra sträckor tog tillsammans'
    summary=subject+' '+(diff===0?'lika lång tid som':goalTime(Math.abs(diff))+' s '+(diff<0?'mindre':'mer')+' än')+' i jämförelseloppet.'
    if(current.changes&&relayValue(current,'spread')<relayValue(before,'spread'))summary+=' Bytena blev också jämnare.'
  }
  return <div className="lh-insights">
    <small>{rows.length} lopp · Samma sträckordning</small>
    <div className="lh-records">
      <div>Bästa sluttid<b>{goalTime(best(rows,'total'),'total')}</b></div>
      {current.changes&&<div>Bästa växlingar<b>{format(best(rows,'exchange'))}</b></div>}
    </div>
    <p>{summary}</p>
    {current.changes&&before&&<button type="button" className="lh-gold lh-play" onClick={()=>show(true)}>▶ Jämför växlingar i 3D</button>}
  </div>
}

function Progress({rows,initial,people,source,stored,onSaved,goalError,reload}){
  const start=Math.max(0,initial)
  const [end,setEnd]=useState(start)
  const [picked,setPicked]=useState(Math.max(0,start-1))
  const [shortcut,highlight]=useState('Föregående')
  function reference(i,label=''){
    setPicked(i)
    highlight(label)
  }
  const [metric,setMetric]=useState(rows[start].changes?'exchange':'total')
  const [compare,play]=useState(false)
  const panel=useRef(null)
  const current=rows[end]
  const name=i=>people.get(current.team.ids[i]).nickname
  const stroke=i=>strokeName(strokeForLeg(current.stroke,i))
  const pair=i=>name(i)+' → '+name(i+1)
  const changes=current.changes
  const metrics=changes?[0,1,2,'exchange','spread','total']:[0,1,2,3,'total']
  const active=metrics.includes(metric)?metric:'total'
  const title=m=>typeof m==='number'?(changes?pair(m):name(m)):goalLabels[m]
  function show(next){
    play(next)
    if(panel.current.getBoundingClientRect().top<0)panel.current.scrollIntoView({block:'start'})
  }
  const candidates=rows.slice(0,end)
  const record=best(candidates,active)
  const bestIndex=candidates.findIndex(r=>relayValue(r,active)===record)
  const base=shortcut==='Bästa tidigare'?bestIndex:picked
  const before=end>0?rows[base]:null
  const sameDay=before?.date===current.date
  // Always keep both selected races visible. A dashed segment spans any
  // races omitted between the earlier result and the last five points.
  const step=Math.max(0,end-5)
  const trend=rows.slice(step,end+1)
  const skipped=base<step
  if(skipped)trend[0]=before
  return <div className="lh-progress" ref={panel} style={{'--lr-accent':clubColors[current.team.color]}}>
    {compare?<Compare request={source.request} before={before} after={current} initial={typeof active==='number'?active:0} back={()=>show(false)}/>:
    <>
      <Squad row={current} people={people} demo={source.demo}/>
      <div className="lh-board">
        <section className="lh-left">
          <div className="lh-pickers">
            <label>Lopp<select value={end} onChange={e=>{const i=Number(e.target.value);setEnd(i);reference(Math.max(0,i-1),'Föregående')}}>
              {rows.map((r,i)=><option key={r.key} value={i}>{label(r)}</option>).reverse()}
            </select></label>
            {!!end&&<label>Jämför med<select value={base} onChange={e=>reference(Number(e.target.value))}>
              {candidates.map((r,i)=><option key={r.key} value={i}>{label(r)}</option>).reverse()}
            </select></label>}
          </div>
          <Trend rows={trend} metric={active} skipped={skipped} select={i=>reference(skipped&&i===0?base:step+i)} title={title(active)}
            reference={before} target={end===rows.length-1?stored?.targets[active]:null}/>
          {skipped&&<p className="lh-caption">Den streckade delen hoppar över {step-base} lopp.</p>}
          {end>1&&<div className="lh-quick">
            {[[end-1,'Föregående'],[0,'Första'],[bestIndex,'Bästa tidigare']].map(([n,t])=>
              <button key={t} type="button" onClick={()=>reference(n,t)} aria-pressed={shortcut===t&&base===n}>{t}</button>)}
          </div>}
          <div className="lh-list" role="group" aria-label="Välj kurva">
            <div className="lh-row"><span>{changes?'Växling':'Sträcka'}</span><span>{before&&!sameDay?date(before):'Då'}</span><span>{sameDay?'Nu':date(current)}</span><span>Skillnad</span></div>
            {metrics.map(m=>{
              const a=before&&relayValue(before,m),b=relayValue(current,m)
              return <button type="button" className="lh-row" key={m} aria-pressed={active===m} onClick={()=>setMetric(m)}>
                <span>{typeof m==='number'&&<i>{m+1}</i>}<span>{m==='spread'?'Jämnhet':title(m)}
                  {typeof m==='number'&&<small>{stroke(m)}{changes?' → '+stroke(m+1):''}</small>}</span></span>
                <span>{a==null?'–':goalTime(a,m)}</span>
                <b>{goalTime(b,m)}</b>
                <strong data-direction={a==null?'same':direction(b-a)}>{a==null?'–':delta(b-a)}</strong>
              </button>
            })}
          </div>
          <p className="lh-caption">{changes?'Jämnhet visar skillnaden mellan kortaste och längsta växlingen. Startreaktionen räknas separat.':
            'Veckans lagkapp sparar sträcktider. Varje simmares bästa genomförda försök räknas.'}</p>
        </section>
        <aside>
          <Insights {...{current,before,rows,show}}/>
          {(source.coach||current.team.ids.includes(source.me))&&<Goals row={rows.at(-1)} {...{stored,onSaved,reload}} error={goalError} coach={source.coach} request={source.request}/>}
          <div className="lh-focus"><small>Prata ihop er</small><p>{changes?'Vad vill ni prova tillsammans för att få jämnare växlingar?':'Hur kan ni hjälpa varandra att få till alla fyra sträckorna?'}</p>
            <span>Alla tider gäller Swim Legends.</span></div>
        </aside>
      </div>
    </>}
  </div>
}

function Archive({data,source,anchor,reload}){
  const people=useMemo(()=>new Map(data.people.map(p=>[p.id,p])),[data])
  const groups=useMemo(()=>groupResults(data.results),[data])
  const [goals,update]=useState(data.goals)
  const [picked,pick]=useState(null)
  const anchored=anchor&&groups.find(g=>g.some(r=>r.key===anchor))
  if(anchor&&!anchored)return <div className="lh-message">Loppet är inte tillgängligt i historiken. Kontrollera att alla fyra är kvar i Klubbrummet.</div>
  if(!groups.length)return <div className="lh-message"><h3>Här börjar lagets resa</h3>
    <p>När alla fyra i ett synligt lag har simmat ett KM-heat eller en veckolagkapp visas det här.</p></div>
  const group=anchored||picked||groups.find(g=>g[0].team.ids.includes(data.me))||groups[0]
  const row=group.at(-1),key=seriesKey(row)
  const formats=[...new Map(groups.map(g=>[discipline(g[0]),g[0]])).values()]
  const teams=groups.filter(g=>discipline(g[0])===discipline(row))
  const related=teams.filter(g=>lineupNote(row,g.at(-1)))
  return <>
    {!anchor&&<div className="lh-filters lh-pickers">
      <label>Gren och bassäng<select value={discipline(row)} onChange={e=>{
        const next=groups.filter(g=>discipline(g[0])===e.target.value)
        pick(next.find(g=>g[0].team.ids.includes(data.me))||next[0])
      }}>{formats.map(r=><option key={discipline(r)} value={discipline(r)}>{formatLabel(r)}</option>)}</select></label>
      <label>Laguppställning<select value={teams.indexOf(group)} onChange={e=>pick(teams[Number(e.target.value)])}>
        {teams.map((g,i)=><option key={seriesKey(g[0])} value={i}>
          {g.at(-1).team.name} · {g[0].team.ids.map(id=>people.get(id).nickname).join(' → ')}
        </option>)}
      </select></label>
    </div>}
    {!!related.length&&<div className="lh-note">{[...new Set(related.map(g=>lineupNote(row,g.at(-1))))].join(' · ')}. Olika uppställningar har egna kurvor och lagmål.</div>}
    <Progress key={key} rows={group} initial={anchor?group.findIndex(r=>r.key===anchor):group.length-1}
      {...{people,reload}} source={{...source,me:data.me}} goalError={data.goalError}
      stored={goals[key]} onSaved={saved=>update(old=>({...old,[key]:saved}))}/>
  </>
}

export default function RelayHistory({source,anchor}){
  const [attempt,retry]=useState(0)
  const [state,setState]=useState(null)
  const reload=()=>retry(n=>n+1)
  useEffect(()=>{
    let live=true
    setState(null)
    Promise.resolve().then(()=>source.request({action:'km-history'})).then(data=>{
      if(live)setState({data})
    }).catch(e=>{if(live)setState({error:e.message||'Historiken kunde inte hämtas.'})})
    return ()=>{live=false}
  },[source.request,attempt])
  return <div className="lh-wrap">{!state?<div className="lh-message" role="status">Hämtar lagens utveckling…</div>:
    state.error?<div className="lh-message" role="alert">{state.error} <button type="button" onClick={reload}>Försök igen</button></div>:
    <Archive {...{source,anchor,reload}} data={state.data}/>}</div>
}
