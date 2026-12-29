import React,{useEffect,useRef,useState} from 'react'
import { offlineDays,roomInterval,roomTopics } from '../shared/legends-room.js'
import { cue } from './legends-cues.js'
import { Buddy } from './legends-hangout.jsx'
import RoomFavorites from './legends-favorites.jsx'
import './legends-lounge.css'

// Live consent is for this visible visit, never an account default. Losing sight
// of the room pauses matching. An abandoned tab also expires on the server.
function useVisit({root,gameId,offer,save}){
  const [joined,join]=useState(false)
  const [visible,show]=useState(false)
  const [error,fail]=useState('')
  const [room,update]=useState(null)
  const send=useRef(save)
  send.current=save
  const config=offer?.config
  useEffect(()=>{
    if(!config)return
    let intersecting=false
    const sync=()=>show(intersecting&&!document.hidden)
    const observer=new IntersectionObserver(([entry])=>{intersecting=entry.isIntersecting;sync()})
    observer.observe(root.current)
    document.addEventListener('visibilitychange',sync)
    return ()=>{observer.disconnect();document.removeEventListener('visibilitychange',sync)}
  },[config,root])
  useEffect(()=>{
    if(!joined||!visible||!config)return
    let timer,current=true
    const visit=crypto.randomUUID()
    const request=move=>send.current({action:'room-visit',config,visit,move,gameId})
    async function pulse(move){
      try{
        const result=await request(move)
        if(!current){
          // A quick exit can reach the server before the enter request.
          if(move==='enter')request('leave').catch(()=>{})
          return
        }
        update(result)
        if(!result.limit||result.pending)timer=setTimeout(()=>pulse('stay'),roomInterval)
      }catch(e){
        if(!current)return
        fail(e.message||'Kunde inte ansluta till Klubbrummet.')
        update(null)
        join(false)
      }
    }
    pulse('enter')
    return ()=>{
      current=false
      clearTimeout(timer)
      request('leave').catch(()=>{})
    }
  },[config,joined,visible,gameId])
  return {joined,error,room,toggle(){fail('');update(null);join(!joined)}}
}

const beat=3900
function Playback({scene,pair,me,still}){
  const last=scene.lines.length-1
  const [step,advance]=useState(()=>still?last:Math.min(last,Math.floor((scene.now-scene.starts)/beat)))
  const [paused,pause]=useState(still)
  const [replay,start]=useState(0)
  useEffect(()=>{
    if(paused||step>=last)return
    const wait=step<0?Math.max(1,scene.starts-scene.now):beat
    const timer=setTimeout(()=>advance(Math.max(0,step+1)),wait)
    return ()=>clearTimeout(timer)
  },[step,paused,replay,last])
  const tip=scene.skills[1-scene.pair.indexOf(me)]
  const cheer=scene.skills.some(Boolean)?'cheer':roomTopics[scene.topic].pose
  return <>
    <div className="hw-pair" aria-live="polite">
      {pair.map((p,i)=><Buddy key={p.id} person={p} name={p.nickname+(p.id===me?' · Du':'')} still={still||paused}
        pose={step===last?cheer:step%2===i?step===0?'wave':'flex':'idle'}
        line={step<i?'…':scene.lines[step-(step-i)%2]}/>)}
    </div>
    <div className="lc-playback">
      <div className="lc-line">
        <b>{step<0?'Snart börjar det!':'Replik '+(step+1)+' av '+scene.lines.length}</b>
        {step===last?<button type="button" onClick={()=>{advance(0);pause(false);start(n=>n+1)}}>Spela igen ↻</button>:
          <button type="button" onClick={()=>pause(!paused)}>{paused?'Fortsätt':'Pausa'}</button>}
      </div>
      {step===last&&<p>{tip?'Jag fick ett tips om '+cue(tip.stroke,tip.part)[0].toLowerCase()+'! Se Min dag på mitt kort.':'Vi ses på avatarkortet under Min dag!'}</p>}
      <details><summary>Läs alla repliker</summary>
        {scene.lines.map((line,i)=><p key={i}><b>{pair[i%2].nickname}</b> {line}</p>)}
      </details>
    </div>
  </>
}

function AwayPermission({offer,gameId,save,onPermission,across}){
  const [busy,wait]=useState(false)
  const [error,fail]=useState('')
  const {revision,until,managed,paused}=offer.offline
  const enabled=managed?!paused:until>Date.now()
  async function toggle(){
    wait(true)
    fail('')
    try{
      const offline=await save({action:'room-permission',config:offer.config,gameId,revision,enabled:!enabled})
      onPermission(offline)
    }catch(e){fail(e.message||'Kunde inte spara ditt val. Uppdatera Klubbrummet.')}
    finally{wait(false)}
  }
  if(offer.pauseOnly&&!enabled)return null
  return <div className="lc-room-actions lc-away">
    <b>Häng när jag är borta</b>
    <p>{managed?'Tränaren har valt min avatar för automatiska samtal i betatestet. Jag kan prata med andra utvalda avatarer när vi är utloggade.':'Min avatar får träffa en utvald klubbkompis som också tackat ja, även när vi är utloggade.'} AI skriver fyra repliker om spelet. Vi ser varandras spelnamn och kan läsa samtalet under Min dag.</p>
    {across===false&&<small>Just nu kan jag bara träffa min grupp. För andra grupper behöver båda välja att synas under Min synlighet i klubben.</small>}
    <small>Högst ett automatiskt samtal per dag. Privata minnen och chattar delas aldrig.</small>
    {enabled&&<small>Om du pausar tas dina automatiska samtal, delade favoriter och gemensamma favoritminnen bort.</small>}
    {managed?<small role="status">{offer.pauseOnly||paused?'Pausat':'På · Tränarstyrt'}</small>:enabled&&<small role="status">{offer.pauseOnly?'Pausat · Tillståndet gäller':'På'} till {new Date(until).toLocaleString('sv-SE',{
      timeZone:'Europe/Stockholm',day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'})}, svensk tid. Om du stänger av tas de automatiska samtalen bort för er båda.</small>}
    <button type="button" disabled={busy} onClick={toggle}>
      {busy?'Sparar…':managed?(paused?'Återuppta automatiska samtal':'Pausa automatiska samtal'):enabled?'Stäng av automatiska samtal':'Tillåt i '+offlineDays+' dygn'}</button>
    {error&&<p role="alert">{error}</p>}
  </div>
}

export default function ClubLounge({data,player,save,onPermission,onFavorites}){
  const root=useRef(null)
  const {me,people,roomAI:offer}=data
  const {joined,room,error,toggle}=useVisit({root,save,offer:offer?.pauseOnly?null:offer,gameId:player.gameId})
  const [peer,choose]=useState(null)
  const still=window.matchMedia('(prefers-reduced-motion: reduce)').matches
  const mine=people.find(p=>p.id===me)
  const others=people.filter(p=>p.id!==me)
  const other=others.find(p=>p.id===peer)||others[0]
  const scene=room?.scene
  const pair=scene?.pair.map(id=>people.find(p=>p.id===id))
  const playing=pair?.every(Boolean)
  const status=room?.pending?'Avatarerna funderar…':room?.failed?'Vi fick inga repliker att visa.':
    room?.limit?'Dagens samtal är klara.':playing?'Samtalet är sparat för idag.':'Väntar på en ny kompis i rummet…'
  if(!mine)return null
  const away=offer?.offline&&<AwayPermission across={data.betaAcross||data.sharing?.friends} offer={offer} gameId={player.gameId} save={save} onPermission={onPermission}/>
  const favorites=offer&&!joined&&<RoomFavorites revokeOnly={offer.pauseOnly} key={offer.offline?.revision} gameId={player.gameId} save={save} updated={onFavorites}
    settings={offer.favorites||{config:offer.config,revision:null,values:{}}}/>
  if(!other)return <section ref={root} className="lc-room-info">{favorites}{away}</section>
  return <section ref={root} className="lc-lounge" aria-label="Häng i Klubbrummet">
    <div className="lc-room-stage">
      <div className="lc-room-badge"><i/>{playing?'AI · Avatarsnack':'Klubbfoto'}</div>
      {playing?<Playback key={scene.id+'-'+scene.lines.length} scene={scene} pair={pair} still={still} me={me}/>:
        <div className="hw-pair">
          <Buddy key={me} person={mine} name={mine.nickname+' · Du'} pose="wave" still={still}/>
          <Buddy key={other.id} person={other} name={other.nickname} pose="cheer" still={still}/>
        </div>}
    </div>
    <div className="lc-room-info">
      <h3>{joined?'Avatarsnack':'Häng i Klubbrummet'}</h3>
      {!joined&&<>
        {others.length>1&&<label>Visa mig tillsammans med
          <select value={other.id} onChange={e=>choose(e.target.value)}>
            {others.map(p=><option key={p.id} value={p.id}>{p.nickname} · {p.otherGroup||data.group}</option>)}
          </select>
        </label>}
        <p>Klubbfotot visar era avatarer även när ni är offline.</p>
      </>}
      {offer&&!offer.pauseOnly&&<div className="lc-room-actions">
        {joined?<><b role="status">{status}</b>
          <p>AI skriver för avatarerna. Ingen simmare har skrivit replikerna. Att spela upp igen är gratis.</p>
          <small>{room?.count||0} av {offer.perPlayer} samtal idag{!room?.limit&&' · Nya kompisar matchas automatiskt.'}</small></>:
          <><b>Ska jag snacka med en kompis nu?</b>
            <p>Spelet väljer en kompis som också tackat ja och har rummet öppet. AI skriver repliker om våra bästa spelmoment. Privata minnen och chattar stannar utanför.</p>
            <small>Gäller detta besök · Högst {offer.perPlayer===1?'ett samtal':offer.perPlayer+' samtal'} idag totalt.</small></>}
        <button type="button" className={joined?'':'sc-primary'} onClick={toggle}>
          {joined?'Avsluta avatarsnack':'Låt min avatar snacka'}</button>
      </div>}
      {error&&<p role="alert">{error}</p>}
      {favorites}
      {away}
    </div>
  </section>
}
