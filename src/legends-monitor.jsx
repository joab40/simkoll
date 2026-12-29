import { PlayerCard } from './legends-players.jsx'
import React,{useEffect,useRef,useState} from 'react'
import { apiRequest } from './api-request.js'
import { legendsUrl } from './swim-legends.jsx'
import { Figure,practiceId } from './legends-club.jsx'
import { practiceClub } from './legends-club-demo.js'
import AquaBoard from './legends-aqua.jsx'
import { RecordList,practiceResults } from './legends-records.jsx'
import { eventLabel,kmTime } from '../shared/legends-km-engine.js'
import { eventsByKey, personalBests, refreshMs, screens } from '../shared/legends-monitor.js'
import { strokeName } from '../shared/legends-player.js'
import { practiceWeek } from '../shared/legends-practice.js'
import { TrainingMonitor, demoProgress } from './legends-monitor-practice.jsx'
import './legends-monitor.css'

const format=n=>n==null?'–':n.toLocaleString('sv-SE')
const version=(p,training)=>[p.group,p.profileId,p.trainingRevision,...(training?
  ['practice',practiceWeek()]:['live',p.revision,p.testPb,p.testPb&&p.trialRevision])].join('/')
const demo=()=>{
  const roster=practiceResults(practiceClub().people)
  return {...roster,people:demoProgress(roster.people)}
}

// Roster reads are cheap. The authoritative card also calculates real
// training credit, so refresh changed cards only, with bounded concurrency.
function useMonitor(group,practice,trainingView){
  const [data,show]=useState(practice?demo:null)
  const [cards,store]=useState({})
  const [error,warn]=useState('')
  const [busy,wait]=useState(false)
  const [time,stamp]=useState(null)
  const [revision,reload]=useState(0)
  const [poll,toggle]=useState(true)
  const force=useRef(false)
  const previousView=useRef(trainingView)
  const cache=useRef(new Map())
  const {id,code,chosen}=group
  const running=poll||trainingView
  useEffect(()=>{
    if(practice)return
    const controller=new AbortController()
    const {signal}=controller
    let reading=false
    let stale
    function clear(){
      store({})
      cache.current.clear()
    }
    function expire(){
      controller.abort()
      clear()
      show(null)
      warn('Kontrollen av delade resultat tog för lång tid. Hämtar på nytt…')
      reload(n=>n+1)
    }
    async function read(){
      if(document.hidden||reading||signal.aborted)return
      reading=true
      wait(true)
      if(trainingView&&!stale)stale=setTimeout(expire,refreshMs*2)
      try{
        const result=await apiRequest(legendsUrl+'&club='+encodeURIComponent(id),code,{
          signal,method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'club-monitor'}),
        })
        if(signal.aborted)return
        if(!Array.isArray(result.people)||!Array.isArray(result.records))throw new Error('Gruppen kunde inte hämtas.')
        if(trainingView){
          clearTimeout(stale)
          stale=setTimeout(expire,refreshMs*2)
        }
        const next={},queue=[]
        for(const p of result.people){
          if((chosen&&p.group!==chosen)||(trainingView&&!p.sharesPractice))continue
          const cached=cache.current.get(p.id)
          if(cached?.version===version(p,trainingView)&&Date.now()-cached.at<180000)next[p.id]=cached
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
            const url=legendsUrl+'&tester='+encodeURIComponent(p.profileId)+'&member='+encodeURIComponent(p.id)+'&group='+encodeURIComponent(p.group)+(trainingView?'&practice=true':p.testPb?'&pb=true':'')
            try{
              const response=await apiRequest(url,code,{signal})
              if(signal.aborted)return
              const scope=trainingView?response:response.card
              if(scope?.member!==p.id||scope.profileId!==p.profileId||scope.group!==p.group)throw new Error()
              if(trainingView&&!response.practice)throw new Error()
              const item={card:response.card,tests:response.tests,training:response.practice,version:version(p,trainingView),at:Date.now()}
              cache.current.set(p.id,item)
              store(old=>({...old,[p.id]:item}))
            }catch{
              if(!signal.aborted)store(old=>({...old,[p.id]:{error:true}}))
            }
          }
        }
        await Promise.all([cardWorker(),cardWorker()])
      }catch(e){
        if(!signal.aborted){show(null);clear();warn(e.message||'Kunde inte hämta gruppen.')}
      }finally{
        reading=false
        if(!signal.aborted)wait(false)
      }
    }
    function visibility(){
      if(document.hidden&&trainingView){
        controller.abort()
        clear()
        reload(n=>n+1)
      }else read()
    }
    if(previousView.current!==trainingView){
      previousView.current=trainingView
      clear()
      force.current=true
    }
    if(running||force.current)read()
    else wait(false)
    force.current=false
    const timer=running&&setInterval(read,refreshMs)
    if(running)document.addEventListener('visibilitychange',visibility)
    return ()=>{controller.abort();clearTimeout(stale);clearInterval(timer);document.removeEventListener('visibilitychange',visibility)}
  },[code,id,chosen,running,practice,revision,trainingView])
  function credited(person,card){
    if(practice){
      show(old=>({...old,people:old.people.map(p=>p.id===person.id?{...p,card}:p)}))
      return
    }
    cache.current.delete(person.id)
    store(old=>({...old,[person.id]:{...old[person.id],card}}))
    force.current=true
    reload(n=>n+1)
  }
  return {data,cards,error,busy,time,poll,toggle,credited,update:()=>{force.current=true;cache.current.clear();reload(n=>n+1)}}
}

function Player({person,entry,name,groupName,inspect,grant}){
  const {nickname,model,activity}=person
  const card=person.card||entry?.card
  const results=personalBests([...person.results,...(entry?.tests||[])])
  return <article className="lm-athlete" data-on={!!activity}>
    <div className="lm-top">
      {person.sharesPractice?<button type="button" className="lm-inspect" aria-label={'Visa utveckling för '+nickname} onClick={inspect}><Figure person={person}/></button>:<Figure person={person}/>}
      <div>
        <small>{activity?screens[activity]:'Ingen aktuell signal'}</small>
        <h3>{nickname}</h3>
        {name&&name!==nickname&&<p>{name}</p>}
        <b>{strokeName(model.favoriteStroke)||'Ej vald specialitet'}</b>
        <p>Nivå {card?.level??person.level??'–'}{groupName&&' · '+groupName}</p>
      </div>
    </div>
    <div className="lm-wallet">
      {['Energi','XP','Mynt'].map((label,i)=><div key={label}>{label}<b>{format([card?.energy,card?.xp,card?.coins][i])}</b></div>)}
    </div>
    <button type="button" className="pc-add-energy" aria-haspopup="dialog" aria-label={'Lägg till energi för '+nickname} onClick={grant}>+ Lägg till energi</button>
    {person.sharesPractice?<button type="button" className="lm-link" onClick={inspect}>Resultatutveckling →</button>:<p className="lm-private">Träningsresultat delas inte</p>}
    {entry?.error&&<p>Kunde inte läsa spelarkortet.</p>}
    <details><summary>Personbästa · {results.length} grenar</summary>
      {!results.length&&<p>Inga delade tider ännu.</p>}
      {results.map(r=><div className="lm-time" key={r.key}>
        <span>{eventLabel(eventsByKey[r.key])} · {eventsByKey[r.key].pool} m<small>{r.source} · {r.date}{r.simulated&&' · Simulerat'}</small></span>
        <b>{kmTime(r.total)}</b></div>)}
    </details>
  </article>
}

function Group({id,chosen,code,profiles,groups}){
  const groupLabels=new Map(groups)
  const practice=id===practiceId
  const [view,change]=useState('all')
  const [query,search]=useState('')
  const [selected,select]=useState(null)
  const [recipient,chooseRecipient]=useState(null)
  const [sprint,chooseSprint]=useState({stroke:'freestyle',calm:false})
  const controls=useRef(null)
  const trainingView=view==='progress'||view==='overview'
  const {data,cards,error,busy,time,poll,toggle,credited,update}=useMonitor({id,code,chosen},practice,trainingView)
  function inspect(p,initial){
    select({id:p.id,initial})
    change('progress')
    controls.current?.scrollIntoView({block:'start'})
  }
  const people=(data?.people||[]).filter(p=>practice||!chosen||p.group===chosen)
  const live=people.filter(p=>p.activity)
  const names=new Map(profiles.map(p=>[p.id,p.displayName]))
  const matches=(view==='active'?live:people).filter(p=>
    [p.nickname,names.get(p.profileId),strokeName(p.model.favoriteStroke)].join(' ').toLowerCase().includes(query.trim().toLowerCase()))
    .sort((a,b)=>(trainingView?0:Number(!!b.activity)-Number(!!a.activity))||a.nickname.localeCompare(b.nickname,'sv'))
  return <>
    <div ref={controls} className="lc-line lm-controls">
      <div className="lc-toggle">{[['all','Alla · '+people.length],['active','Aktiva · '+live.length],['progress','Resultatutveckling'],['overview','Gruppöversikt'],['records','Spelrekord'],['aqua','AQUA-toppen']].map(([key,title])=>
        <button type="button" key={key} aria-pressed={view===key} onClick={()=>{select(null);change(key)}}>{title}</button>)}</div>
      {view!=='records'&&view!=='aqua'&&<input type="search" aria-label="Sök spelare" placeholder="Namn eller simsätt" value={query} onChange={e=>{select(null);search(e.target.value)}}/>}
    </div>
    {practice?<p className="lc-note">Övningsläge · Exempel på spelare och tider. Ingen kontakt med simmarnas konton.</p>:
      <div className="lc-line">
        <p role="status">{busy?'Uppdaterar…':time?'Hämtat '+time.toLocaleTimeString('sv-SE'):''} {poll||trainingView?' · Var 30:e sekund':' · Pausad'}</p>
        <div className="lc-line">
          {!trainingView&&<button type="button" onClick={()=>toggle(!poll)}>{poll?'Pausa':'Fortsätt'}</button>}
          <button type="button" disabled={busy} onClick={update}>Hämta igen ↻</button>
        </div>
      </div>}
    {recipient&&<PlayerCard person={recipient} profile={profiles.find(p=>p.id===recipient.profileId)}
      practice={practice} code={code} energyOnly close={()=>chooseRecipient(null)} updated={credited}
      data={{groupId:recipient.group,group:recipient.group}}/>}
    {error&&<p role="alert">{error}</p>}
    {data&&(trainingView?<TrainingMonitor people={matches} cards={cards} names={names} busy={busy} selected={selected}
      overview={view==='overview'} sprint={sprint} chooseSprint={chooseSprint} open={inspect} back={()=>change('overview')}/>:
        view==='aqua'?<AquaBoard people={people} recordsFrom={data.recordsFrom} practice={practice}/>:
        view==='records'?<RecordList records={data.records} classRecords={data.classRecords} recordsFrom={data.recordsFrom} practice={practice}/>:<>
      {matches.length===0&&<p className="lc-note">{people.length?'Inga spelare matchar urvalet.':'Gruppens avatarer visas när simmarna går med i Klubbrummet.'}</p>}
      <div className="lm-grid">{matches.map(p=><Player key={p.id} person={p} groupName={groupLabels.get(p.group)} name={names.get(p.profileId)} entry={cards[p.id]} grant={()=>chooseRecipient(p)} inspect={()=>inspect(p)}/>)}</div>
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
      <div><small>Swim Legends · Bara för tränare</small><h2>Tränarmonitorn 2.0</h2></div>
      <label>Grupp<select value={chosen} onChange={e=>choose(e.target.value)}>
        {options.map(([key,title])=><option key={key} value={key}>{title}</option>)}
      </select></label>
    </div>
    <Group key={chosen || id+'-all'} {...{id,chosen,code,profiles,groups}}/>
  </div></div>
}
