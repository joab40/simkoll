import React, { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { requestArtist } from './legends-illustration.jsx'
import { Sprite,face } from './legends-wardrobe.jsx'
import { walker } from './legends-graphics/promenade.js'
import { mapHeight,mapWidth,places,pointAt,remainingPath,stops,walkFrame,waveLift,worldLight } from './legends-world.js'
import { useMapFriends,Visitors } from './legends-world-friends.jsx'
import { FriendPanel } from './legends-world-panel.jsx'
import { Speech,EnergyClock } from './legends-speech.jsx'
import Scenery from './legends-world-scenery.jsx'
import './legends-world.css'
import './legends-world-friends.css'

const paths={
  flag:'M5 22V3h8l1 2h7v10h-8l-1-2H5',
  duel:'M3 3l4 1 11 11-3 3L4 7zM14 19l5-5m-2 3 4 4M3 21l4-4m-2-3 5 5M14 7l3-3 4-1-1 4-3 3M7 14l2-2',
  gym:'M4 8v8M1.5 10v4M7 6v12M20 8v8M22.5 10v4M17 6v12M7 12h10',
  outdoor:'M3 21V4h18v17M7 4v5l5 3 5-3V4M12 12v5l-3 4m3-4 3 4M13.5 8a1.5 1.5 0 1 1-3 0 1.5 1.5 0 0 1 3 0',
  pool:'M4 13V5a2 2 0 0 1 4 0M14 13V5a2 2 0 0 1 4 0M4 7h10M4 11h10M2 16q2.5-2 5 0t5 0 5 0 5 0M2 20q2.5-2 5 0t5 0 5 0 5 0',
  hall:'M4 12l6-4-4-3 3-2 7 6-4 3M17 5a2 2 0 1 0 4 0 2 2 0 0 0-4 0M2 15q2.5-2 5 0t5 0 5 0 5 0M2 19q2.5-2 5 0t5 0 5 0 5 0',
  club:'M2 20v-1a6 5 0 0 1 6-5h2a6 5 0 0 1 6 5v1M9 10a3.5 3.5 0 1 0 0-7 3.5 3.5 0 1 0 0 7M16 4q6 3 0 6m2 4q4 1 4 6',
  day:'M12 7a5 5 0 1 0 0 10 5 5 0 1 0 0-10M12 1v2m0 18v2M1 12h2m18 0h2M4 4l1.5 1.5m13 13L20 20M4 20l1.5-1.5m13-13L20 4',
  evening:'M20.7 14.5A9 9 0 0 1 9.5 3.3a9 9 0 1 0 11.2 11.2ZM17 3v6m-3-3h6',
  back:'M20 12H4m7-7-7 7 7 7',
  pause:'M8 5v14m8-14v14',play:'M7 4v16l12-8z',
  fit:'M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6',
  zoom:'M11 5v12M5 11h12M3 11a8 8 0 1 0 16 0 8 8 0 0 0-16 0M17 17l5 5',
}
function Icon({name}){
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" aria-hidden="true">
    <path d={paths[name]}/>
  </svg>
}

function position(x,y){
  return {left:x/mapWidth*100+'%',top:y/mapHeight*100+'%'}
}

// Also let a swimmer tap the building or the water itself. The labelled
// buttons above the same landmarks provide keyboard and screen reader access.
const grounds={
  outdoor:'M302 323L358 203L461 208L419 330Z',
  pool:'M475 379L503 270L801 288L771 399L730 397L714 457L502 445L518 382Z',
  hall:'M776 486L850 285L1018 307L1012 349L1186 363L1155 596L838 590Z',
  club:'M1186 363L1431 390L1387 603L1155 596Z',
  gym:'M989 282L1019 147L1472 163L1534 268L1425 381L1000 345Z',
}

function useLight(mode){
  const [now,setNow]=useState(()=>new Date())
  useEffect(()=>{
    const sync=()=>setNow(new Date())
    const tick=setInterval(sync,15000)
    document.addEventListener('visibilitychange',sync)
    return ()=>{
      clearInterval(tick)
      document.removeEventListener('visibilitychange',sync)
    }
  },[])
  return worldLight(now,mode)
}

function Promenade({model,tired,place,target,arrive,still,fit,greeting}){
  const hello=useRef(null)
  hello.current=greeting
  const avatar=useRef(null),figure=useRef(null),trail=useRef(null)
  const distance=useRef(stops[place]),draw=useRef(null),direction=useRef(place==='club'?-1:1)
  const pose=useRef({phase:0,stride:0,direction:direction.current,seconds:0})
  useLayoutEffect(()=>{
    function prepare(paint){
      draw.current=walker(figure.current,model,paint,tired)
      draw.current(pose.current)
    }
    return requestArtist(model,prepare,()=>prepare(null))
  },[model,tired])

  useLayoutEffect(()=>{
    const scene=avatar.current.parentElement
    const viewport=scene.parentElement
    function follow(){
      const x=pointAt(distance.current).x/mapWidth*scene.clientWidth
      viewport.scrollLeft=x-viewport.clientWidth/2
    }
    follow()
    const observer=new ResizeObserver(follow)
    observer.observe(scene)
    observer.observe(viewport)
    return ()=>observer.disconnect()
  },[fit])

  useLayoutEffect(()=>{
    const node=avatar.current,scene=node.parentElement,viewport=scene.parentElement
    const end=stops[target||place],start=target?distance.current:end
    const began=performance.now()
    const path=trail.current
    const moving=target!==null
    if(moving&&start!==end)direction.current=end>start?1:-1
    let frame,last=-Infinity
    function animate(now){
      const seconds=still?0:now/1000
      if(now-last>=(moving?0:65)){
        last=now
        const {distance:d,stride,fraction}=walkFrame(start,end,still?Infinity:now-began)
        distance.current=d
        if(moving||now===began){
          const {x,y}=pointAt(d)
          viewport.scrollLeft=x/mapWidth*scene.clientWidth-viewport.clientWidth/2
          Object.assign(node.style,position(x,y))
          if(moving)path.setAttribute('points',remainingPath(d,end))
        }
        const wave=hello.current&&!moving&&!still?waveLift((now-hello.current.start)/1000):0
        pose.current={phase:(Math.abs(d-start)/112)%1,direction:wave?hello.current.direction:direction.current,stride,seconds,wave}
        draw.current?.(pose.current)
        if(moving&&fraction===1){
          arrive(target)
          return
        }
      }
      if(!still)frame=requestAnimationFrame(animate)
    }
    animate(began)
    return ()=>cancelAnimationFrame(frame)
  },[target,place,still,arrive])

  return <>
    {target&&<svg className="hw-trail" viewBox={'0 0 '+mapWidth+' '+mapHeight} aria-hidden="true">
      <polyline ref={trail} fill="none" stroke="#fff9bd" strokeWidth="7" strokeLinecap="round" strokeDasharray="3 16"/>
      <ellipse cx={pointAt(stops[target]).x} cy={pointAt(stops[target]).y} rx="29" ry="12" fill="#ffb40099" stroke="#fff" strokeWidth="4"/>
    </svg>}
    <div className="hw-avatar" ref={avatar} aria-hidden="true">
      <canvas ref={figure} width="220" height="312"/>
    </div>
  </>
}

export default function World(props){
  const {world,update,model,nickname,energy,go}=props
  const friends=useMapFriends(props)
  const {show,people,items,status,greeting}=friends
  const duels=items.filter(i=>i.unread||i.incoming&&!i.result).length
  const waves=people.filter(p=>p.wave)
  const {place,light}=world
  const {time,night}=useLight(light)
  const [target,setTarget]=useState(null)
  const [reduced,setReduced]=useState(()=>window.matchMedia('(prefers-reduced-motion: reduce)').matches)
  const {fit=false,still=reduced}=world
  useEffect(()=>{
    const media=window.matchMedia('(prefers-reduced-motion: reduce)')
    const sync=()=>{
      setReduced(media.matches)
      update(w=>({...w,still:undefined}))
    }
    media.addEventListener('change',sync)
    return ()=>media.removeEventListener('change',sync)
  },[update])
  const arrive=React.useCallback(id=>{
    update(w=>({...w,place:id}))
    setTarget(null)
  },[update])
  const active=target||place
  const location=places[active]
  const tips=[
    ...(people.length?[{text:waves.length?'Vi har fått en vinkning! Vill du vinka tillbaka?':'Vem ska vi vinka till eller utmana?',label:'Visa kompisar'}]:[]),
    {text:energy===0?'Vi kan öva gratis i utebadet!':'Ska vi simma långbana i utebadet?',label:'Gå till utebadet',place:'pool'},
    {text:'Ska vi sätta ihop ett lag för lagkapp?',label:'Gå till simhallen',place:'hall'},
    {text:'Ska vi köra mage, handstående eller pullups?',label:'Gå till utegymmet',place:'outdoor'},
    {text:'Vi kan kolla våra personbästan i styrka!',label:'Gå till styrkegymmet',place:'gym'},
  ]
  const motionLabel=still?'Slå på rörelser':'Stäng av rörelser'
  const fitLabel=fit?'Följ min avatar':'Visa hela kartan'
  return <section className="hw-world" aria-label="Himlabadet" style={{'--night':night}} data-still={still} data-fit={fit}>
    <div className="hw-bar">
      <button type="button" onClick={()=>update({...world,open:false})} aria-label="Tillbaka till startmenyn"><Icon name="back"/></button>
      <h2><small>Sundsvall</small>Himlabadet</h2>
      <div role="group" aria-label="Belysning" className="hw-light">
        {Object.entries({auto:'Automatiskt ljus efter svensk tid',day:'Dagsljus',evening:'Kvällsljus'}).map(([id,title])=>
          <button type="button" key={id} title={title} aria-label={title} aria-pressed={id===light}
            onClick={()=>update({...world,light:id})}>
            {id==='auto'?<><i/>{time}</>:<Icon name={id}/>}
          </button>)}
      </div>
      <button type="button" title={motionLabel} aria-label={motionLabel} onClick={()=>update({...world,still:!still})}><Icon name={still?'play':'pause'}/></button>
    </div>
    <div className="hw-map">
      <div className="hw-viewport">
        <div className="hw-stage">
          <img alt="" width={mapWidth} height={mapHeight} src="/swim-legends-himlabadet.webp" draggable="false"/>
          <Scenery/>
          <svg className="hw-grounds" viewBox={'0 0 '+mapWidth+' '+mapHeight} aria-hidden="true" fill="transparent">
            {Object.entries(grounds).map(([id,path])=><path key={id} d={path} onClick={()=>setTarget(id)}/>)}
          </svg>
          {Object.entries(places).map(([id,p])=>
            <button type="button" key={id} className={'hw-pin hw-'+id} aria-label={'Gå till '+p.name}
              style={{...position(...p.pin),'--pin':p.color}} aria-current={place===id&&!target?'location':undefined}
              data-target={target===id} onClick={()=>setTarget(id)}>
              <span><Icon name={id}/></span><b>{p.name}</b>
            </button>)}
          <Visitors {...{friends,still}}/>
          <Promenade {...{model,place,target,still,arrive,fit,greeting}} tired={energy===0}/>
        </div>
      </div>
      <button className="hw-fit" aria-label={fitLabel} title={fitLabel} type="button" onClick={()=>update({...world,fit:!fit})}><Icon name={fit?'zoom':'fit'}/></button>
      {!friends.panel&&status&&<div role="status" className="hw-toast">{status}</div>}
    </div>
    <div className="hw-social" role="group" aria-label="Kompisar på kartan">
      {friends.hangout?.status==='incoming'?
        <button type="button" className="hw-invited" onClick={()=>show('hangout')}><Icon name="club"/>Simhäng!</button>:
        <button type="button" onClick={()=>show('group')}>
          <Icon name="club"/>Kompisar {people.length>0&&<b>{people.length}</b>}{!!waves.length&&' 👋'}
        </button>}
      <button type="button" onClick={()=>go('trial',{panel:'challenges'})}>
        <Icon name="duel"/>Dueller {!!duels&&<b>{duels}</b>}
      </button>
      <button type="button" onClick={()=>go('club',{panel:'cup'})}><Icon name="flag"/>Mina lag</button>
    </div>
    {friends.panel&&<FriendPanel {...props} friends={friends} still={still}/>}
    <div className="hw-nav" role="group" aria-label="Platser">
      {Object.entries(places).map(([id,p])=>
        <button type="button" key={id} aria-pressed={active===id} aria-label={p.name} style={{'--pin':p.color}} onClick={()=>setTarget(id)}>
          <Icon name={id}/>{p.short||p.name}
        </button>)}
    </div>
    <div className="hw-dock">
      <div className="hw-info">
        <Sprite model={model} crop={face}/>
        <div role="status">
          <small>{nickname}{energy!=null&&<> · <span>ϟ {energy} energi</span></>}</small>
          <strong>{target?'På väg till '+location.name.toLowerCase():location?.name||'Vart vill du gå?'}</strong>
          <EnergyClock daily={props.daily}/>
        </div>
      </div>
      {target?<button type="button" onClick={()=>arrive(target)}>Hoppa över →</button>:
        location?<div className="hw-actions">
          {location.actions.map(([label,screen,options],i)=>
            <button key={label} type="button" className={i===0?'sc-primary':''} onClick={()=>go(screen,options)}>{label}{!i&&'\u00a0→'}</button>)}
        </div>:<Speech tips={tips} choose={tip=>tip.place?setTarget(tip.place):show('group')}/>}
    </div>
  </section>
}
