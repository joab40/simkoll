import { useEffect,useRef,useState } from 'react'
import { startVisiblePolling } from './visible-refresh.js'

async function example(player){
  const {practiceClub}=await import('./legends-club-demo.js')
  const {me,people}=practiceClub(player)
  return {joined:true,people:people.filter(p=>p.id!==me&&p.nickname!==player.nickname)
    .map(p=>({...p,duels:true,here:p.id==='demo-1'||p.id==='demo-3'}))}
}

// No shared cache. Stop reading the group as soon as the view closes.
export function useWorldRoster({save,player,onRevoked}){
  const api=useRef()
  api.current={save,player,onRevoked}
  const [roster,setRoster]=useState(null)
  const [error,fail]=useState('')
  const [attempt,retry]=useState(0)
  const [panel,show]=useState(null)
  const joined=roster?.joined
  const [partner,choosePartner]=useState(null)
  const hangouts=roster?.hangouts||(roster?.hangout?[roster.hangout]:[])
  const hangout=hangouts.find(h=>h.peer===partner)||hangouts.find(h=>h.status==='incoming')||
    hangouts.find(h=>h.sessionId)||hangouts[0]
  const inRoom=!!hangout?.sessionId
  const [meetingBusy,markBusy]=useState(false)
  const [meetingError,meetingFail]=useState('')
  const version=useRef(0),moving=useRef(false)
  async function meet(move,pick){
    if(moving.current||!hangout||!save)return
    moving.current=true
    version.current++
    markBusy(true)
    meetingFail('')
    try{
      const data=await save({action:'world-hangout',move,recipient:hangout.peer,config:hangout.config,
        sessionId:hangout.sessionId,round:hangout.mine?.length,pick})
      if(!data?.hangout)throw new Error('Hämta gruppen igen.')
      setRoster(prev=>prev&&(prev.hangouts?{...prev,hangouts:prev.hangouts.map(h=>
        h.peer===data.hangout.peer?data.hangout:h)}:{...prev,hangout:data.hangout}))
      if(move==='leave')show(null)
    }catch(e){meetingFail(e.message||'Kunde inte uppdatera Simhäng.');retry(n=>n+1)}
    finally{moving.current=false;markBusy(false)}
  }
  useEffect(()=>{
    let current=true
    const stop=startVisiblePolling(async()=>{
      if(moving.current)return
      const request=version.current
      const {save,player}=api.current
      try{
        const data=await (save?save({action:'world-open'}):example(player))
        if(!Array.isArray(data?.people))throw new Error('Kunde inte läsa gruppen.')
        if(!current||request!==version.current)return
        setRoster(data)
        fail('')
      }catch(e){
        if(!current||request!==version.current)return
        setRoster(null)
        fail(e.message||'Kunde inte hämta kompisarna.')
        if(e.status===403)api.current.onRevoked?.()
      }
    },inRoom?3500:save?15000:60000,{freshFor:inRoom?1500:5000})
    return ()=>{current=false;stop()}
  },[player.gameId,attempt,inRoom])

  return {hangout,hangouts,choosePartner,meet,meetingBusy,meetingError,people:roster?.people||[],joined,error,reload:()=>retry(n=>n+1),panel,show}
}
