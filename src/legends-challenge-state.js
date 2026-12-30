import { useEffect,useRef,useState } from 'react'
import { startVisiblePolling } from './visible-refresh.js'

const expires=()=>new Date(Date.now()+7*86400000).toISOString()
const same=(item,id,event,pool)=>!item.result&&item.peer===id&&item.pool===pool&&
  item.stroke===event.stroke&&item.distance===event.distance
export function useChallenges(player,save,screen,onRevoked){
  const [data,setData]=useState(null)
  const [badge,setBadge]=useState(null)
  const [error,setError]=useState('')
  const [busy,setBusy]=useState(false)
  const lock=useRef(false),version=useRef(0),demo=useRef(null)
  const api=useRef()
  api.current={save,onRevoked,player}
  const trials=['trial','records','tour'].includes(screen)
  const badgeOnly=!!save&&(screen==='home'||screen==='club')
  const available=!!player&&(!save||player.joined||trials)
  const visible=available&&(trials||screen==='home'||screen==='world'||screen==='club')
  function fail(e){
    setError(e.message||'Kunde inte hämta utmaningarna.')
    if(e.status===403)api.current.onRevoked?.()
  }
  async function load(){
    if(lock.current)return
    const n=++version.current
    const {save,player}=api.current
    try{
      if(!save&&!demo.current){
        const {practiceDuels}=await import('./legends-club-demo.js')
        if(n!==version.current)return
        const event={distance:50,stroke:'breaststroke'}
        const people=practiceDuels(player,event,25).people
        const sender=people.find(p=>p.id==='demo-3')||people[0]
        demo.current={joined:true,sharing:true,people:{[sender.id]:sender},items:[
          {id:'demo',unread:true,incoming:true,peer:sender.id,total:sender.total,pool:25,...event,expires:expires()},
        ]}
      }
      if(badgeOnly){
        const result=await save({action:'challenge-badge',gameId:player.gameId})
        if(n===version.current){setBadge(result.count);setData(null);setError('')}
        return
      }
      const next=save?await save({action:'challenge-open',gameId:player.gameId}):demo.current
      if(!Array.isArray(next?.items)||!next.people)throw new Error('Kunde inte läsa utmaningarna.')
      if(n===version.current){setBadge(null);setData(next);setError('')}
    }catch(e){if(n===version.current){setBadge(null);setData(null);fail(e)}}
  }
  useEffect(()=>{
    if(!available){setBadge(null);setData(null);demo.current=null}
    if(!visible)return
    const stop=startVisiblePolling(load,screen==='world'?30000:90000,{freshFor:15000})
    return ()=>{++version.current;stop()}
  },[visible,available,player?.gameId,screen,badgeOnly])
  async function act(body,simulate){
    if(lock.current)return false
    ++version.current
    lock.current=true;setBusy(true);setError('')
    try{
      const answer=save?await save({...body,gameId:player.gameId}):simulate()
      if(!answer||!(body.action==='challenge-send'?answer.sent:
        body.action==='challenge-push'?answer.push===body.enabled:answer.id===body.id))throw new Error('Kunde inte bekräfta svaret.')
      return true
    }catch(e){fail(e);return false}
    finally{lock.current=false;setBusy(false)}
  }
  function update(fn){
    setData(current=>current?fn(current):current)
    if(!save&&demo.current)demo.current=fn(demo.current)
  }
  async function respond(item,decline=false){
    if(await act({action:decline?'challenge-decline':'challenge-read',id:item.id},()=>item)){
      update(d=>({...d,items:decline?d.items.filter(i=>i.id!==item.id):d.items.map(i=>i.id===item.id?{...i,unread:false}:i)}))
    }
  }
  async function push(enabled){
    if(await act({action:'challenge-push',enabled},()=>({push:enabled})))update(d=>({...d,push:enabled}))
  }
  async function send(person,event,pool,total){
    const {distance,stroke}=event
    if(!total||!data?.sharing)return
    const body={action:'challenge-send',opponentId:person.id,pool,distance,stroke,total}
    if(!await act(body,()=>({sent:true})))return
    if(!save){
      const item={id:crypto.randomUUID(),incoming:false,peer:person.id,total,pool,distance,stroke,expires:expires()}
      demo.current={...data,people:{...data.people,[person.id]:person},items:[item,...data.items]}
    }
    await load()
  }
  function finish(id,total){
    if(!save&&demo.current){
      const items=demo.current.items.map(i=>i.id!==id?i:{...i,result:total,unread:false,date:new Date().toISOString()})
      demo.current={...demo.current,items}
      setData(demo.current)
    } // Online, leaving the race restarts polling with an immediate refresh.
  }
  return {data,busy,error,load,push,send,finish,respond,demo:!save,
    count:badgeOnly&&badge!==null?badge:data?.items.filter(i=>i.unread).length||0,
    pending:(id,event,pool)=>data?.items.find(i=>same(i,id,event,pool))}
}
