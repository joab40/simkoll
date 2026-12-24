import React,{useCallback,useEffect,useMemo,useState} from 'react'
import { apiRequest } from './api-request.js'
import { legendsUrl } from './swim-legends.jsx'
import { eventLabel } from '../shared/legends-km-engine.js'
import { HistoryContext } from './legends-history-entry.jsx'
import { arenaHeat,replayLanes } from './legends-km-results.jsx'
import ArenaStudio from './legends-arena.jsx'
import './legends-relay-monitor.css'

function availableHeats(results){
  const heats=new Map()
  for(const entry of results){
    if(entry.kind!=='km')continue
    const id=entry.meetId+':'+entry.heat
    if(!heats.has(id))heats.set(id,{...entry,id,names:[]})
    heats.get(id).names.push(entry.team.name)
  }
  return [...heats.values()].reverse()
}

export default function RelayMonitor({code,navigate}){
  const [history,setHistory]=useState(null)
  const [selection,select]=useState('')
  const [heat,setHeat]=useState(null)
  const [error,warn]=useState('')
  const [version,refresh]=useState(0)
  const request=useCallback((payload,signal)=>apiRequest(legendsUrl,code,{
    method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload),signal,
  }),[code])
  const choices=useMemo(()=>availableHeats(history?.results||[]),[history])
  const chosen=choices.find(c=>c.id===selection)
  // Reuse the authorized result list. Only the selected heat needs the
  // full race snapshot. Refreshing never simulates or writes a result.
  const source=useMemo(()=>({coach:true,request:payload=>payload.action==='km-history'&&history?history:request(payload)}),[history,request])
  useEffect(()=>{
    const controller=new AbortController()
    request({action:'km-history'},controller.signal).then(result=>{
      if(!controller.signal.aborted)setHistory(result)
    }).catch(e=>{if(!controller.signal.aborted)warn(e.message||'Kunde inte läsa lagens historik.')})
    return ()=>controller.abort()
  },[request,version])
  useEffect(()=>{
    if(!chosen)return
    const controller=new AbortController()
    request({action:'km-get',id:chosen.meetId},controller.signal).then(({people,meet})=>{
      if(controller.signal.aborted)return
      const race=meet.heats[chosen.heat]
      if(!race?.done||!meet.events[race.event]?.relay)throw new Error('Loppet är inte tillgängligt.')
      const lanes=replayLanes(meet,meet.events[race.event],race,new Map(people.map(p=>[p.id,p])))
      if(!lanes.length)throw new Error('Inga kompletta lag är längre synliga i detta heat.')
      setHeat(arenaHeat(meet,race,lanes))
    }).catch(e=>{if(!controller.signal.aborted)warn(e.message||'Kunde inte öppna loppet.')})
    return ()=>controller.abort()
  },[request,chosen])
  function pick(id){
    warn('');select(id);setHeat(null)
  }
  function reload(){
    pick('');setHistory(null);refresh(n=>n+1)
  }
  return <section className="ar-monitor">
    <div className="ar-chooser">
      <div>
        <small>Swim Legends · Arenastudion 4.0</small>
        <h2>Lagkappsmonitor</h2>
      </div>
      <button type="button" onClick={()=>navigate('km')}>Tävlingscentralen →</button>
      <button type="button" onClick={reload}>Uppdatera ↻</button>
      <label>Välj lopp
        <select value={selection} onChange={e=>pick(e.target.value)}>
          <option value="">Övningsläge · Hajarna mot Blixtarna</option>
          {choices.map(c=><option key={c.id} value={c.id}>
            {c.date} · {c.title} · {eventLabel({...c,relay:true})} · {c.pool} m · {c.round} · {c.names.join(' / ')}
          </option>)}
        </select>
      </label>
      {error?<p role="alert">{error}</p>:<p role="status">{!history?'Hämtar lagkapper…':chosen?
        heat?chosen.names.join(' · ')+(heat.partial?' · Endast synliga lag visas.':''):'Hämtar startfältet…':
        choices.length?choices.length+' sparade heat från KM och publicerade serieomgångar. Välj ett lopp för att följa era lag.':
          'Här visas era lag efter första simulerade KM-lagkappen eller publicerade serieomgången. Prova med exempellagen nedan.'}</p>}
    </div>
    <HistoryContext.Provider value={source}>
      {!selection?<ArenaStudio monitor/>:heat&&<ArenaStudio key={selection} monitor heat={heat}/>}
    </HistoryContext.Provider>
  </section>
}
