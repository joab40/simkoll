import React,{useEffect,useRef,useState} from 'react'
import { apiRequest } from './api-request.js'
import { legendsUrl } from './swim-legends.jsx'
import { Figure,practiceId } from './legends-club.jsx'
import { practiceClub } from './legends-club-demo.js'
import { RecordList,practiceResults } from './legends-records.jsx'
import { eventLabel,kmTime } from '../shared/legends-km-engine.js'
import { eventsByKey, personalBests, refreshMs, screens } from '../shared/legends-monitor.js'
import { strokeName } from '../shared/legends-player.js'
import './legends-monitor.css'

const format=n=>n==null?'–':n.toLocaleString('sv-SE')
const version=p=>[p.revision,p.trainingRevision,p.testPb,p.testPb&&p.trialRevision].join('/')
const demo=()=>practiceResults(practiceClub().people)

// Roster reads are cheap. The authoritative card also calculates real
// training credit, so refresh changed cards only, with bounded concurrency.
function useMonitor(group,practice){
  const [data,show]=useState(practice?demo:null)
  const [cards,store]=useState({})
  const [error,warn]=useState('')
  const [busy,wait]=useState(false)
  const [time,stamp]=useState(null)
  const [revision,reload]=useState(0)
  const [poll,toggle]=useState(true)
  const force=useRef(false)
  const cache=useRef(new Map())
  const {id,code}=group
  useEffect(()=>{
    if(practice)return
    const controller=new AbortController()
    const {signal}=controller
    let reading=false
    async function read(){
      if(document.hidden||reading||signal.aborted)return
      reading=true
      wait(true)
      try{
        const result=await apiRequest(legendsUrl+'&club='+encodeURIComponent(id),code,{
          signal,method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'club-monitor'}),
        })
        if(signal.aborted)return
        if(!Array.isArray(result.people)||!Array.isArray(result.records))throw new Error('Gruppen kunde inte hämtas.')
        const next={},queue=[]
        for(const p of result.people){
          const cached=cache.current.get(p.id)
          if(cached?.version===version(p)&&Date.now()-cached.at<180000)next[p.id]=cached
          else queue.push(p)
        }
        cache.current=new Map(Object.entries(next))
        store(next)
        show(result)
        stamp(new Date())
        warn('')
        async function cardWorker(){
          while(queue.length&&!signal.aborted){
            const p=queue.shift()
            const url=legendsUrl+'&tester='+encodeURIComponent(p.profileId)+'&member='+encodeURIComponent(p.id)+'&group='+encodeURIComponent(p.group)+(p.testPb?'&pb=true':'')
            try{
              const {card,tests}=await apiRequest(url,code,{signal})
              if(signal.aborted)return
              if(card?.member!==p.id||card.profileId!==p.profileId||card.group!==p.group)throw new Error()
              const item={card,tests,version:version(p),at:Date.now()}
              cache.current.set(p.id,item)
              store(old=>({...old,[p.id]:item}))
            }catch{
              if(!signal.aborted)store(old=>({...old,[p.id]:{error:true}}))
            }
          }
        }
        await Promise.all([cardWorker(),cardWorker()])
      }catch(e){
        if(!signal.aborted){show(null);store({});cache.current.clear();warn(e.message||'Kunde inte hämta gruppen.')}
      }finally{
        reading=false
        if(!signal.aborted)wait(false)
      }
    }
    if(poll||force.current)read()
    else wait(false)
    force.current=false
    const timer=poll&&setInterval(read,refreshMs)
    if(poll)document.addEventListener('visibilitychange',read)
    return ()=>{controller.abort();clearInterval(timer);document.removeEventListener('visibilitychange',read)}
  },[code,id,poll,practice,revision])
  return {data,cards,error,busy,time,poll,toggle,update:()=>{force.current=true;cache.current.clear();reload(n=>n+1)}}
}

function Player({person,entry,name}){
  const {nickname,model,activity}=person
  const card=person.card||entry?.card
  const results=personalBests([...person.results,...(entry?.tests||[])])
  return <article className="lm-athlete" data-on={!!activity}>
    <div className="lm-top">
      <Figure person={person}/>
      <div>
        <small>{activity?screens[activity]:'Ingen aktuell signal'}</small>
        <h3>{nickname}</h3>
        {name&&name!==nickname&&<p>{name}</p>}
        <b>{strokeName(model.favoriteStroke)||'Ej vald specialitet'}</b>
        <p>Nivå {card?.level??person.level??'–'}</p>
      </div>
    </div>
    <div className="lm-wallet">
      {['Energi','XP','Mynt'].map((label,i)=><div key={label}>{label}<b>{format([card?.energy,card?.xp,card?.coins][i])}</b></div>)}
    </div>
    {entry?.error&&<p>Kunde inte läsa spelarkortet.</p>}
    <details><summary>Personbästa · {results.length} grenar</summary>
      {!results.length&&<p>Inga delade tider ännu.</p>}
      {results.map(r=><div className="lm-time" key={r.key}>
        <span>{eventLabel(eventsByKey[r.key])} · {eventsByKey[r.key].pool} m<small>{r.source} · {r.date}</small></span>
        <b>{kmTime(r.total)}</b></div>)}
    </details>
  </article>
}

function Group({id,chosen,code,profiles}){
  const practice=id===practiceId
  const {data,cards,error,busy,time,poll,toggle,update}=useMonitor({id,code},practice)
  const [view,change]=useState('all')
  const [query,search]=useState('')
  const people=(data?.people||[]).filter(p=>practice||!chosen||p.group===chosen)
  const live=people.filter(p=>p.activity)
  const names=new Map(profiles.map(p=>[p.id,p.displayName]))
  const matches=(view==='active'?live:people).filter(p=>
    [p.nickname,names.get(p.profileId),strokeName(p.model.favoriteStroke)].join(' ').toLowerCase().includes(query.trim().toLowerCase()))
    .sort((a,b)=>Number(!!b.activity)-Number(!!a.activity)||a.nickname.localeCompare(b.nickname,'sv'))
  return <>
    <div className="lc-line lm-controls">
      <div className="lc-toggle">{[['all','Alla · '+people.length],['active','Aktiva · '+live.length],['records','Klubbrekord']].map(([key,title])=>
        <button type="button" key={key} aria-pressed={view===key} onClick={()=>change(key)}>{title}</button>)}</div>
      {view!=='records'&&<input type="search" aria-label="Sök spelare" placeholder="Namn eller simsätt" value={query} onChange={e=>search(e.target.value)}/>}
    </div>
    {practice?<p className="lc-note">Övningsläge · Exempel på spelare och tider. Ingen kontakt med simmarnas konton.</p>:
      <div className="lc-line">
        <p role="status">{busy?'Uppdaterar…':time?'Hämtat '+time.toLocaleTimeString('sv-SE'):''} {poll?' · Var 30:e sekund':' · Pausad'}</p>
        <div className="lc-line">
          <button type="button" onClick={()=>toggle(!poll)}>{poll?'Pausa':'Fortsätt'}</button>
          <button type="button" disabled={busy} onClick={update}>Hämta igen ↻</button>
        </div>
      </div>}
    {error&&<p role="alert">{error}</p>}
    {data&&(view==='records'?<RecordList records={data.records} recordsFrom={data.recordsFrom} practice={practice}/>:<>
      {matches.length===0&&<p className="lc-note">{people.length?'Inga spelare matchar urvalet.':'Gruppens avatarer visas när simmarna går med i Klubbrummet.'}</p>}
      <div className="lm-grid">{matches.map(p=><Player key={p.id} person={p} name={names.get(p.profileId)} entry={cards[p.id]}/>)}</div>
      <p>Aktiv betyder att en spelvy varit synlig under de senaste 75 sekunderna. PB omfattar KM och Sverigetouren samt bästa testtider som simmaren valt att dela. Saldon hämtas från spelarkorten.</p>
    </>)}
  </>
}

export default function Monitor({groups,profiles,code}){
  const [selected,choose]=useState('')
  const options=[...(groups.length>1?[['','Alla grupper']]:[]),...groups,[practiceId,'Övningsläge']]
  const [chosen]=options.find(([key])=>key===selected)||options[0]
  const id=chosen===practiceId?practiceId:groups[0][0]
  return <div className="sc-game lc-club"><div className="lc-body">
    <div className="lc-line lc-title lm-title">
      <div><small>Swim Legends · Bara för tränare</small><h2>Tränarmonitor</h2></div>
      <label>Grupp<select value={chosen} onChange={e=>choose(e.target.value)}>
        {options.map(([key,title])=><option key={key} value={key}>{title}</option>)}
      </select></label>
    </div>
    <Group key={id} {...{id,chosen,code,profiles}}/>
  </div></div>
}
