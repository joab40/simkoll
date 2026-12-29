import React,{useEffect,useLayoutEffect,useRef,useState} from 'react'
import { questionsFor,meetingsToLearn } from '../shared/legends-hangout.js'
import { requestArtist } from './legends-illustration.jsx'
import { useWorldRoster } from './legends-world-roster.js'
import { clips,reactions } from './legends-graphics/animation/motion.js'
import './legends-world-friends.css'
import { animationArtist } from './legends-graphics/animation/render.js'

function partner({people,hangout}){
  return hangout&&people.find(p=>p.id===hangout.peer)
}

export function HangoutLink({friends,person}){
  const games=friends.hangouts||[friends.hangout]
  if(!person&&games.length>1)return <div className="hw-hang-links">
    {games.map(game=><HangoutLink key={game.peer} friends={friends} person={game.peer}/>)}
  </div>
  const hangout=person?games.find(g=>g?.peer===person):friends.hangout
  const peer=partner({...friends,hangout})
  if(!peer)return null
  const {status}=hangout
  const label=status==='incoming'?peer.nickname+' bjuder in till Simhäng':
    status==='waiting'?'Väntar på '+peer.nickname:
    status==='playing'?'Fortsätt med '+peer.nickname:
    status==='done'?'Visa era svar':'Simhäng med '+peer.nickname
  return <button type="button" className="hw-hang-link" onClick={()=>{friends.choosePartner?.(peer.id);friends.show('hangout')}}>{label} →</button>
}

export function Buddy({person,name,line,pose,still}){
  const canvas=useRef(null)
  const [failed,fail]=useState(false)
  const look=JSON.stringify(person.model)
  const growth=person.growth??person.model.careerGrowth
  useEffect(()=>{
    const model=JSON.parse(look)
    let frame
    const release=requestArtist(model,artist=>{
      const draw=animationArtist(artist,model)
      const start=performance.now()
      const clip=clips[pose]||reactions[pose]
      let last=-Infinity
      function paint(now){
        const time=still||pose==='idle'?clip.preview:Math.min(clip.preview,(now-start)/(clip.seconds*1000))
        if(now-last>32||time===clip.preview){
          draw(canvas.current,{id:pose,time,growth})
          last=now
        }
        if(!still&&pose!=='idle'&&time<clip.preview)frame=requestAnimationFrame(paint)
      }
      paint(start)
    },()=>fail(true))
    return ()=>{release?.();cancelAnimationFrame(frame)}
  },[look,growth,pose,still])
  return <div>
    <div className="hw-says" aria-hidden={!line}>{line}</div>
    <canvas ref={canvas} hidden={failed} width="320" height="420" aria-hidden="true"/>
    {failed&&<span aria-hidden="true">🏊</span>}
    <strong>{name}</strong>
  </div>
}

function TimeLeft({until}){
  const [now,tick]=useState(Date.now)
  useEffect(()=>{
    const timer=setInterval(()=>tick(Date.now()),1000)
    return ()=>clearInterval(timer)
  },[])
  const seconds=Math.max(0,Math.ceil((until-now)/1000))
  return <small>{Math.floor(seconds/60)}:{String(seconds%60).padStart(2,'0')} kvar</small>
}

export function Hangout({friends,player,model,still}){
  const {hangout,meet,meetingBusy,meetingError}=friends
  const peer=partner(friends)
  const {status,mine=[],theirs=[],expiresAt,meetings=0,learned,optedIn,counted}=hangout||{}
  const [perform,play]=useState(false)
  const [forget,confirm]=useState(false)
  const performing=perform&&learned
  const [step,advance]=useState(Math.max(0,mine.length-1))
  if(!peer)return <p role="status">Simhäng är inte tillgängligt just nu.</p>
  const active=status==='playing'||status==='done'
  const hangoutRounds=questionsFor(hangout?.edition)
  const round=hangoutRounds[step]
  const matched=theirs.filter((p,i)=>mine[i]===p).length
  const revealed=theirs.length>step
  const done=revealed&&step===hangoutRounds.length-1
  const message=performing?'Nu kan vi varandras segergester!':status==='incoming'?peer.nickname+' vill spela med dig!':
    status==='waiting'?'Väntar på att '+peer.nickname+' ska tacka ja…':
    status==='cooldown'?'Mötet är slut. Ni kan snart bjuda in varandra igen.':
    done?'Ni valde lika i '+matched+' av '+hangoutRounds.length+' rundor!':
    active?round.question:'Hur synkade är ni?'
  function pose(pick){
    if(revealed)return round.poses?.[pick]||(mine[step]===theirs[step]?'cheer':'wave')
    return active||status==='cooldown'?'idle':'wave'
  }
  return <div className="hw-hang">
    <div className="hw-title"><b>Simhäng{active&&' · '+(step+1)+' / '+hangoutRounds.length}</b>
      {expiresAt&&<TimeLeft until={expiresAt}/>}</div>
    <h3 aria-live="polite">{message}</h3>
    {(performing||status!=='cooldown')&&<div className="hw-pair" aria-live="polite">
      <Buddy person={{model:model||player.model}} name="Du" still={still} pose={performing?learned[0]:pose(mine[step])}
        line={performing?'Kolla, jag kan din gest!':active?round.answers[mine[step]]||'…':status==='waiting'?'Hänger du på?':'Hej!'}/>
      <Buddy person={peer} name={peer.nickname} still={still} pose={performing?learned[1]:pose(theirs[step])}
        line={performing?'Och jag kan din!':active?round.answers[theirs[step]]||'…':status==='incoming'?'Hänger du på?':status==='waiting'?'…':'Hej!'}/>
    </div>}
    {(status==='incoming'||status==='ready')&&<>
      <p>Välj varsin replik i tre rundor. Ni ser svaren när båda har valt. Avsluta när du vill.</p>
      <button type="button" className="sc-primary" disabled={meetingBusy} onClick={()=>meet(status==='ready'?'invite':'accept')}>
        {status==='ready'?'Bjud in '+peer.nickname:'Tacka ja'}</button>
    </>}
    {active&&!done&&(revealed?<><p role="status">{mine[step]===theirs[step]?'Samma svar!':'Olika svar!'} · {matched} lika hittills</p>
      <button type="button" className="sc-primary" onClick={()=>advance(step+1)}>Nästa fråga →</button></>:
      mine.length>step?<p role="status">Väntar på {peer.nickname}…</p>:
      round.answers.map((text,i)=><button type="button" key={text} disabled={meetingBusy} onClick={()=>meet('pick',i)}>{text}</button>))}
    {done&&!learned&&<>
      <p>Efter {meetingsToLearn} möten som båda vill minnas lär ni er varandras segergest. När ni avslutar sparas bara antalet och de upplåsta gesterna.</p>
      {optedIn?<p role="status">{counted?'Mötet räknas!':'Du vill minnas mötet. Det räknas om båda vill.'}</p>:
        <button type="button" className="sc-primary" disabled={meetingBusy} onClick={()=>meet('learn')}>Jag vill minnas mötet</button>}
    </>}
    {(done||status==='ready'||status==='cooldown')&&<>
      {learned?<button type="button" className="sc-primary" onClick={()=>play(!perform)}>
        {performing?'Tillbaka':'Visa vad vi lärt oss →'}</button>:
        <small>{meetings} av {meetingsToLearn} möten till varandras segergest</small>}
      {meetings>0&&(forget?<div className="hw-tabs">
        <button type="button" disabled={meetingBusy} onClick={()=>confirm(false)}>Avbryt</button>
        <button type="button" disabled={meetingBusy} onClick={()=>meet('forget')}>Ja, glöm för båda</button>
      </div>:<button type="button" disabled={meetingBusy} onClick={()=>confirm(true)}>Glöm våra framsteg</button>)}
    </>}
    {meetingError&&<p role="alert">{meetingError}</p>}
    {hangout.sessionId&&<button type="button" disabled={meetingBusy} onClick={()=>meet('leave')}>
      {status==='incoming'?'Nej tack':status==='waiting'?'Dra tillbaka':'Avsluta för båda'}</button>}
  </div>
}
function ClubMeeting({friends,player}){
  const dialog=useRef(null)
  const close=()=>friends.show(null)
  useLayoutEffect(()=>{
    const node=dialog.current
    node.showModal()
    return ()=>node.close()
  },[])
  return <dialog ref={dialog} className="hw-sheet" aria-label="Simhäng" onCancel={close}>
    <div>
      <header>
        <button type="button" onClick={close}>← Klubbrummet</button>
        <button type="button" aria-label="Stäng och visa Klubbrummet" onClick={close}>✕</button>
      </header>
      {friends.error?<p role="alert">{friends.error}</p>:
        <Hangout key={friends.hangout?.sessionId||friends.hangout?.peer} friends={friends} player={player}
          still={window.matchMedia('(prefers-reduced-motion: reduce)').matches}/>}
    </div>
  </dialog>
}

export default function ClubHangout({player,save,onRevoked}){
  const friends=useWorldRoster({player,save:body=>save({...body,gameId:player.gameId}),onRevoked})
  return <>
    <HangoutLink friends={friends}/>
    {friends.panel&&<ClubMeeting friends={friends} player={player}/>}
  </>
}
