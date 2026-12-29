import Partners from './legends-partners.jsx'
import React,{useMemo,useState} from 'react'
import { kmTime, raceSkills, swimRace } from '../shared/legends-km-engine.js'
import { studio } from './legends-arena/race.js'
import { usePublished } from './legends-studio-context.js'
import ArenaStudio from './legends-arena.jsx'

// A local exercise using the same legs, takeovers and clock as a KM heat.
// Never writes a trial, standings or other players' progress.
export default function RecordRelay({item,line,person,progress,player,save,club}){
  const [mates,choose]=useState([null,null,null])
  const techniques=usePublished('technique')?.value
  const heat=useMemo(()=>{
    const others=studio.swimmers.filter(s=>s.avatar!==person.model.avatar).slice(0,3)
    const team=[{...person,skills:raceSkills(progress)},...others.map((p,i)=>mates[i]||{...p,nickname:p.name})]
    const event={...item,teams:[{name:'Mitt övningslag',color:0,crest:0}]}
    const swimmers=team.flatMap(p=>Array(item.distance/item.pool).fill(p))
    const racers=team.map(p=>({...p,skills:{...p.skills,gap:progress.career.gap}}))
    const result=swimRace(event,item.pool,racers,()=>.5)
    return {trial:true,target:line,event,pool:item.pool,laneCount:8,preferred:4,techniques,
      lanes:[{id:0,lane:4,swimmers,...result}],round:'Rekordutmaning'}
  },[item,line,person,progress,techniques,mates])
  return <>
    <div className="pb-between"><strong>{item.label} · {item.pool} m bassäng</strong>
      <b style={{color:line.color}}>{line.label} · {line.category} · {kmTime(line.total)}</b></div>
    <p>Du simmar första sträckan i övningslaget. Linjen visar {line.splits.length?'rekordets mellantider':'rekordets snittfart'}. Inga resultat sparas.</p>
    <Partners {...{player,save,mates,choose,club}} event={item.stroke}/>
    <ArenaStudio key={JSON.stringify(mates.map(p=>p?.id))} heat={heat}/>
  </>
}
