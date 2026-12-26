import React,{useEffect,useLayoutEffect,useRef,useState} from 'react'
import { startVisiblePolling } from './visible-refresh.js'
import { requestArtist } from './legends-illustration.jsx'
import { walker } from './legends-graphics/promenade.js'
import { guestPose,mapHeight,mapWidth,mapVisitors,pickTeammate,pointAt,practiceSquads,stops,waveLift } from './legends-world.js'

async function example(player){
  const {practiceClub}=await import('./legends-club-demo.js')
  const {me,people}=practiceClub(player)
  return {joined:true,people:people.filter(p=>p.id!==me&&p.nickname!==player.nickname)
    .map(p=>({...p,duels:true,here:p.id==='demo-1'||p.id==='demo-3'}))}
}

// No shared cache. Stop reading the group as soon as the map closes.
export function useMapFriends({save,player,box,world,update,onRevoked}){
  const api=useRef()
  api.current={save,player,onRevoked}
  const [roster,setRoster]=useState(null)
  const [visible,share]=useState(false)
  const [error,fail]=useState('')
  const [attempt,retry]=useState(0)
  const [panel,show]=useState(null)
  const [status,notify]=useState('')
  const [greeting,greet]=useState(null)
  const [focus,locate]=useState(null)
  const [sending,send]=useState(false)
  const [cooldown,wait]=useState(false)
  const joined=roster?.joined
  useEffect(()=>{
    let current=true
    const stop=startVisiblePolling(async()=>{
      const {save,player}=api.current
      try{
        const data=await (save?save({action:'world-open'}):example(player))
        if(!Array.isArray(data?.people))throw new Error('Kunde inte läsa gruppen.')
        if(!current)return
        setRoster(data)
        fail('')
        if(!data.joined)share(false)
      }catch(e){
        if(!current)return
        setRoster(null)
        fail(e.message||'Kunde inte hämta kompisarna.')
        if(e.status===403)api.current.onRevoked?.()
      }
    },save?15000:60000,{freshFor:5000})
    return ()=>{current=false;stop()}
  },[player.gameId,attempt])

  // An explicit choice for this visit only. Serialize sign-off behind a
  // pending renewal, and fall back to the short server lease on disconnect.
  const queue=useRef(Promise.resolve())
  useEffect(()=>{
    if(!visible||!joined||!api.current.save)return
    const call=api.current.save
    let current=true
    function presence(here){
      queue.current=queue.current.then(async()=>{
        if(here&&(!current||document.hidden))return
        const data=await call({action:'world-presence',visible:here})
        if(data?.visible!==here)throw new Error()
      }).catch(()=>{
        if(current){share(false);notify('Kunde inte uppdatera närvaron. Markeringen släcks automatiskt.')}
      })
    }
    const sync=()=>presence(!document.hidden)
    const timer=setInterval(()=>{if(!document.hidden)presence(true)},20000)
    document.addEventListener('visibilitychange',sync)
    sync()
    return ()=>{
      current=false
      clearInterval(timer)
      document.removeEventListener('visibilitychange',sync)
      presence(false)
    }
  },[visible,joined,player.gameId])

  useEffect(()=>{
    if(!cooldown)return
    const timer=setTimeout(()=>wait(false),save?30000:2400)
    return ()=>clearTimeout(timer)
  },[cooldown])
  useEffect(()=>{
    if(!status&&!greeting)return
    const timer=setTimeout(()=>{notify('');greet(null)},3200)
    return ()=>clearTimeout(timer)
  },[status,greeting])
  async function wave(person){
    if(sending||cooldown)return
    send(true)
    try{
      if(save&&!(await save({action:'world-wave',recipient:person.id}))?.sent)throw new Error('Försök igen.')
      wait(person.id)
      const slot=mapVisitors(people,items,person.id).findIndex(p=>p.id===person.id)
      const direction=guestPose(slot,0,true).x>pointAt(stops[world.place]).x?1:-1
      greet({id:person.id,start:performance.now(),direction})
      notify(save?'Du vinkade till '+person.nickname+'!':person.nickname+' vinkar tillbaka!')
      show(null)
    }catch(e){notify(e.message||'Kunde inte vinka. Försök igen.')}
    finally{send(false)}
  }
  const people=roster?.people||[]
  const items=box.data?.items||[]
  const visitors=mapVisitors(people,items,greeting?.id||focus?.id)
  function find(id){
    locate({id})
    show(null)
    update(w=>({...w,fit:false}))
  }
  const teams=practiceSquads(world.squads,people)
  const team=world.team||0
  function select(index){update(w=>({...w,team:index}))}
  function toggle(id){update(w=>({...w,squads:pickTeammate(teams,team,id)}))}
  return {people,joined,error,reload:()=>retry(n=>n+1),visible,share,visitors,items,
    panel,show,status,greeting,wave,sending,cooldown,teams,team,toggle,select,focus,find}
}

function Visitor({person,index,still,invite,open,hello,focus}){
  const node=useRef(null),canvas=useRef(null),paintFrame=useRef(null),pose=useRef(null)
  const paused=useRef(false),elapsed=useRef(0)
  const {nickname,wave,here}=person
  const model=JSON.stringify({...person.model,careerGrowth:person.growth})
  useLayoutEffect(()=>{
    const look=JSON.parse(model)
    function ready(paint){
      paintFrame.current=walker(canvas.current,look,paint,false)
      if(pose.current)paintFrame.current(pose.current)
    }
    return requestArtist(look,ready,()=>ready(null))
  },[model])
  useLayoutEffect(()=>{
    let frame,last
    const received=wave?performance.now():null
    const button=node.current
    function draw(now){
      if(last===undefined||now-last>=50){
        const dt=last===undefined?0:Math.min(.1,(now-last)/1000)
        last=now
        const start=hello?.start||received
        const waving=start&&now-start<2300
        if(!paused.current&&!waving)elapsed.current+=dt
        const p=guestPose(index,elapsed.current,still)
        if(waving||paused.current){
          p.stride=0
          p.wave=waving&&!still?waveLift((now-start)/1000):0
          p.seconds=still?0:now/1000
          if(hello)p.direction=-hello.direction
        }
        button.style.left=p.x/mapWidth*100+'%'
        button.style.top=p.y/mapHeight*100+'%'
        pose.current=p
        paintFrame.current?.(p)
      }
      if(!still)frame=requestAnimationFrame(draw)
    }
    draw(performance.now())
    return ()=>cancelAnimationFrame(frame)
  },[index,still,hello,wave])
  useLayoutEffect(()=>{
    if(!focus)return
    const button=node.current
    const frame=requestAnimationFrame(()=>{
      const viewport=button.parentElement.parentElement
      viewport.scrollLeft=button.offsetLeft-viewport.clientWidth/2
      button.focus({preventScroll:true})
    })
    return ()=>cancelAnimationFrame(frame)
  },[focus])
  return <button type="button" className="hw-guest" ref={node} data-route={index} data-invite={invite} data-wave={!!wave||!!hello}
    aria-label={nickname+(wave?' vinkar':'')+(invite?' utmanar dig':'')+(here?' · Här nu':'')}
    onPointerEnter={()=>{paused.current=true}} onPointerLeave={()=>{paused.current=false}}
    onFocus={()=>{paused.current=true}} onBlur={()=>{paused.current=false}} onClick={open}>
    <canvas width="180" height="255" ref={canvas} aria-hidden="true"/>
    <b>{here&&<i className="hw-here"/>}<span>{nickname}</span></b>
    {(wave||invite||hello)&&<em>{wave||hello?'👋': 'Duell!'}</em>}
  </button>
}

export function Visitors({friends,still}){
  const {visitors,items,show,greeting,focus}=friends
  return visitors.map((person,index)=><Visitor key={person.id} {...{person,index,still}}
    invite={items.some(i=>i.peer===person.id&&i.incoming&&!i.result)}
    hello={greeting?.id===person.id?greeting:null} focus={focus?.id===person.id?focus:null}
    open={()=>show(person.id)}/>)
}
