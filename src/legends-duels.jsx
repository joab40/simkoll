import React,{useEffect,useMemo,useRef,useState} from 'react'
import { kmTime } from '../shared/legends-km-engine.js'
import { trialKey } from '../shared/legends-trials.js'
import { hundredths } from '../shared/legends-trial-analysis.js'
import { Illustration } from './legends-illustration.jsx'
import { deferredPanel } from './deferred-panel.jsx'
import { trialHeat } from './legends-arena/trial.js'
import './legends-duels.css'

const Replay=deferredPanel(()=>import('./legends-arena.jsx'),'Öppnar duellen…')

// Never resurrect a selection after a course change, late response or failed read.
export function useDuelOpponents(enabled,save,player,event,pool,initialId=null){
  const [list,setList]=useState(null)
  const [id,choose]=useState(initialId)
  const [request,reload]=useState(0)
  const key=trialKey(pool,event)
  const api=useRef(save)
  useEffect(()=>{api.current=save},[save])
  useEffect(()=>{
    setList(null)
    if(!enabled)return
    let current=true
    async function read(){
      try{
        const data=api.current?await api.current({action:'trial-duels',includeInvites:true,pool,distance:event.distance,stroke:event.stroke}):
          (await import('./legends-club-demo.js')).practiceDuels(player,event,pool)
        if(!current)return
        const people=[...data.people].sort((a,b)=>a.nickname.localeCompare(b.nickname,'sv'))
        setList({key,joined:data.joined,people})
        choose(old=>people.some(p=>p.id===old)?old:null)
      }catch(error){
        if(current)setList({key,error:error.message||'Kunde inte hämta gruppen.'})
      }
    }
    read()
    return ()=>{current=false}
  },[enabled,key,player.gameId,request])
  const data=enabled&&list?.key===key?list:null
  const opponent=data?.people?.find(p=>p.id===id)
  function refresh(){choose(null);setList(null);reload(n=>n+1)}
  return {data,opponent,choose,refresh}
}

export function Matchup({person,opponent,mine,finished=false}){
  return <div className="pd-match" aria-label="Startfält">
    {[person,opponent].map((p,i)=><div className="pd-side" key={i}>
      <div className="pd-face"><Illustration model={p.model} view="face"/><i>{4+i}</i></div>
      <div><small>{i?'Kompisens PB':finished?'Din tid':'Ditt PB'}</small>
        <b>{p.nickname}</b><strong>{i?p.total?kmTime(p.total):'Ingen tid':mine?kmTime(mine):'Första loppet'}</strong></div>
    </div>)}
    <span aria-hidden="true">VS</span>
  </div>
}

export function DuelPicker({duel,best,person,busy,club,demo}){
  const {data,choose,opponent,refresh}=duel
  if(!data)return <p role="status">Hämtar gruppens speltider…</p>
  if(data.error)return <div className="pb-empty" role="alert">{data.error}
    <button type="button" onClick={refresh}>Försök igen</button></div>
  const {people,joined}=data
  if(!joined||!people.length)return <div className="pb-empty">
    <b>{joined?'Ingen delad tid i den här grenen ännu':'Hitta dina simmarkompisar'}</b>
    <p>{joined?'Prova en annan gren eller bassäng. Du kan dela dina egna spel-PB under Min synlighet i klubben.':
      'Gå med i Klubbrummet för att utmana dina simmarkompisar.'}</p>
    <div className="pb-actions">
      {joined&&<button type="button" onClick={refresh}>Uppdatera</button>}
      {club&&<button type="button" onClick={club}>Till Klubbrummet →</button>}
    </div>
  </div>
  const gap=p=>Math.abs(p.total-best.total)
  const closest=best&&people.filter(p=>p.total).reduce((a,b)=>a&&gap(a)<=gap(b)?a:b,null)
  return <section className="pd-picker" data-picked={!!opponent} aria-label="Välj simmarkompis">
    <div className="pb-between"><div><span className="pb-eyebrow">{demo?'Exempelgruppen':'Simmarkompisar'} · {people.length} {people.length===1?'kompis':'kompisar'}</span>
      <h3>Vem tar bana 5?</h3></div>
      {closest&&<button type="button" className="pd-closest" disabled={busy} onClick={()=>choose(closest.id)}>Hitta jämnt motstånd</button>}
      {opponent&&<button type="button" className="pd-change" disabled={busy} onClick={()=>choose(null)}>Byt kompis</button>}
    </div>
    <div className="pd-list">{people.map(p=><button type="button" key={p.id} disabled={busy}
      aria-pressed={p===opponent} onClick={()=>choose(p.id)}>
      <Illustration model={p.model} view="face"/>
      <span>{p.nickname}<small>{p.otherGroup&&p.otherGroup+' · '}Nivå {p.level}</small></span>
      <span>{p.total?kmTime(p.total):'–'}<small>{!p.total?'Inget PB än':!best?'Spel-PB':p.total===best.total?'Samma PB':
        hundredths(gap(p))+' s '+(p.total<best.total?'snabbare':'långsammare')}</small></span>
    </button>)}</div>
    <div aria-live="polite">{opponent&&<Matchup {...{person,opponent}} mine={best?.total}/>}</div>
    <small>{opponent&&!opponent.total?'Kompisen kan ta emot en utmaning redan före sitt första PB.':
      'Du kan simma mot kompisens sparade tid. I din grupp och i en gemensam betagrupp kan ni också skicka utmaningar.'}</small>
  </section>
}

function DuelSplits({row,other,pool}){
  let me=0,peer=0
  const marks=[['Start',row.reactions[0],other.reactions[0]],...row.times.map((time,i)=>
    [(i+1)*pool+' m',me+=time,peer+=other.times[i]])]
  return <details className="pb-splits"><summary>Jämför start och mellantider</summary>
    <div className="pb-table"><table aria-label="Duellens tider från startsignalen">
      <thead><tr><th>Moment</th><th>Du</th><th>Bana 5</th><th>Skillnad</th></tr></thead>
      <tbody>{marks.map(([label,a,b])=><tr key={label}>
        <th>{label}</th><td>{label==='Start'?hundredths(a):kmTime(a)}</td><td>{label==='Start'?hundredths(b):kmTime(b)}</td>
        <td className={a<b?'pb-ahead':''}>{a===b?'Lika':hundredths(a-b)+(a<b?' före':' efter')}</td>
      </tr>)}</tbody>
    </table></div>
  </details>
}

export function DuelResult({opponent,person,event,pool,result,retry,replay,show,invited}){
  const panel=useRef(null)
  const delta=result.total-opponent.total
  const heat=useMemo(()=>trialHeat(event,pool,person,result,result.ghost,opponent),[event,pool,person,result,opponent])
  return <section className="pd-result" ref={panel} aria-label="Duellresultat">
    <div className="pb-between"><div><span className="pb-eyebrow">Kompisduellen</span>
      <h3>{delta===0?'Oavgjort på hundradelen!':delta<0?'Du vann med '+hundredths(delta)+' s!':
        hundredths(delta)+' s efter i mål'}</h3></div>
      <div className="pb-actions">
        <button type="button" aria-expanded={replay} onClick={()=>{
          show(!replay)
          panel.current.scrollIntoView({block:'start'})
        }}>{replay?'Stäng repris':'▶ Se duellen i 3D'}</button>
        <button type="button" onClick={retry}>{invited?'Till utmaningar →':'Kör igen ↻'}</button>
      </div>
    </div>
    {replay?<Replay heat={heat}/>:<Matchup {...{person,opponent}} mine={result.total} finished/>}
    <DuelSplits row={result} other={opponent.score} pool={pool}/>
  </section>
}
