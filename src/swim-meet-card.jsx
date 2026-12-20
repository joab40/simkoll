import React,{useEffect,useState} from 'react'
import { apiRequest } from './api-request.js'
import { startVisiblePolling } from './visible-refresh.js'
import './swim-meets.css'

const date = (d,weekday=false) => d && new Date(d+'T12:00:00').toLocaleDateString('sv-SE',{day:'numeric',month:'short',weekday:weekday?'short':undefined})
export const meetDate = m => [date(m.start)+(m.end!==m.start?' – '+date(m.end):'')+' '+m.end.slice(0,4),m.city,m.course].filter(Boolean).join(' · ')
const stamp = t=>new Date(t).toLocaleString('sv-SE',{timeZone:'Europe/Stockholm',month:'short',day:'numeric',hour:'2-digit',minute:'2-digit'})
export const legName = (event,leg)=> 'Sträcka '+leg+' av '+event.legs+(/medley/i.test(event.label) && event.legs===4 ? ' · '+['Ryggsim','Bröstsim','Fjärilsim','Frisim'][leg-1] : '')
export const teamLabel = team=>/^\d+$/.test(team)?'Lag '+team:team

function Meet({meet,today,initiallyOpen}){
  const [expanded,setExpanded]=useState(initiallyOpen)
  const races=meet.starts.map(s=>({...s,event:meet.events.find(e=>e.no===s.no)})).sort((a,b)=>
    a.event.day.localeCompare(b.event.day) || a.event.session.localeCompare(b.event.session,'sv',{numeric:true}) || a.no-b.no)
  const relays=races.filter(s=>s.team)
  const updated=relays.filter(s=>s.changed_at).map(s=>s.changed_at).sort().at(-1)
  const [showAll,setShowAll]=useState(false)
  const focus=races.find(s=>s.event.day>=today)?.event.day || races[0]?.event.day
  const visible=showAll ? races : races.filter(s=>s.event.day===focus || !s.event.day || s.changed_at)
  return <article className="race-ticket">
    <header>
      <h2><button className="race-toggle" type="button" aria-expanded={expanded} onClick={()=>setExpanded(value=>!value)}>
      <span className="race-eyebrow"><svg width="23" height="19" viewBox="0 0 24 20" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M3 19V2M4 3C10 0 14 7 21 3V12C15 16 10 9 4 12"/></svg>Tävlingsinfo</span>
      <span className="race-name">{meet.title}</span>
      <span className="race-date">{meetDate(meet)}</span>
      <span className="race-toggle-label">{expanded?'Dölj':'Visa starter'} <span aria-hidden="true">{expanded?'↑':'↓'}</span></span>
      </button></h2>
      <div className="race-counts"><b>{races.length-relays.length} {races.length-relays.length===1?'individuell start':'individuella starter'}</b><b>{relays.length} {relays.length===1?'lagkapp':'lagkapper'}</b></div>
    </header>
    {updated && <div className="race-update">Laguppställning uppdaterad · {stamp(updated)}</div>}
    {expanded && <div className="race-body">
      {visible.map(({no,event,time,pool,team,leg,changed_at},i)=>{
        const prev=visible[i-1]?.event
        return <React.Fragment key={no}>
          {(prev?.session!==event.session || prev?.day!==event.day) && <h3>{[event.day===today?'Idag':date(event.day,true),event.session && 'Pass '+event.session].filter(Boolean).join(' · ') || 'Mina starter'}</h3>}
          <div className={'race-start'+(team?' relay':'')}>
            <span aria-label={'Gren '+no}>{no}</span>
            <div><strong>{event.label}</strong>
              {team && <b>{teamLabel(team)} · {legName(event,leg)}</b>}
              {changed_at && <small>Ändrad {stamp(changed_at)}</small>}
              {time && <small>{team?'Lagets anmälningstid':'Anmälningstid'} {time} {pool && '· '+pool}</small>}
            </div>
          </div>
        </React.Fragment>
      })}
      {(showAll || visible.length<races.length) && <button type="button" className="secondary-button" aria-expanded={showAll} onClick={()=>setShowAll(!showAll)}>{showAll?'Visa färre':'Visa hela tävlingen · '+races.length+' starter'}</button>}
    </div>}
  </article>
}

export default function SwimMeetCard({code,target,historyOnly=false}){
  const [meets,setMeets]=useState(null)
  const [opened,setOpened]=useState(target)
  const notice=React.useRef(null)
  const [error,setError]=useState(false)
  const [retry,setRetry]=useState(0)
  useEffect(()=>{
    const controller=new AbortController()
    const scope=historyOnly?'&meetWindow=past':target?'':'&meetWindow=current'
    const load=async ()=>{
      try{
        const result=await apiRequest('/api/profiles?swimMeets=true'+scope,code,{signal:controller.signal,retry:false})
        if(!controller.signal.aborted){setMeets(result.meets);setError(false)}
      }catch{ if(!controller.signal.aborted)setError(true) }
    }
    if(historyOnly){void load();return ()=>controller.abort()}
    const stop=startVisiblePolling(load,60000)
    return ()=>{controller.abort();stop()}
  },[code,retry,historyOnly,Boolean(target)])
  const loaded=meets!==null
  useEffect(()=>{
    if(loaded && opened)notice.current?.scrollIntoView({block:'center'})
  },[loaded,opened])
  if(error)return <section className="race-error" role="alert">{historyOnly?'Tidigare tävlingar kunde inte hämtas.':'Det gick inte att bekräfta aktuella starter.'} <button className="secondary-button" onClick={()=>setRetry(n=>n+1)}>Försök igen</button></section>
  if(!meets || (!meets.length && !opened))return null
  const featured=opened && meets.find(m=>m.id===opened.meetId)
  const others=meets.filter(m=>m!==featured)
  const today=new Date().toLocaleDateString('sv-SE',{timeZone:'Europe/Stockholm'})
  const render=m=><Meet key={m.id} meet={m} today={today} initiallyOpen={m===featured}/>
  if(historyOnly){
    const past=meets.filter(m=>m.end<today).sort((a,b)=>b.end.localeCompare(a.end))
    if(!past.length)return null
    return <section className="race-agenda"><details>
      <summary>Tidigare tävlingar · {past.length}</summary>
      {past.map(render)}
    </details></section>
  }
  const current=others.filter(m=>m.end>=today)
  if(!opened && !current.length)return null
  return <section className="race-agenda">
    {opened && <div ref={notice} className="race-change" role="status">
      <div><strong>{featured && featured.end<today?'Tidigare laguppställning':'Aktuell laguppställning'}</strong>
        {opened.events.map(no=>{
          const start=featured?.starts.find(s=>s.no===no && s.team)
          return <p key={no}>Gren {no} · {start ? teamLabel(start.team)+' · sträcka '+start.leg : 'Du har ingen sträcka i den här grenen.'}</p>
        })}
      </div>
      <button type="button" className="secondary-button" onClick={()=>setOpened(null)}>Stäng</button>
    </div>}
    {featured && render(featured)}
    {current.map(render)}
  </section>
}
