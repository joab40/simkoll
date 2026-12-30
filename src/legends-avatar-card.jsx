import { stages } from '../shared/legends-pacing.js'
import React,{useCallback,useEffect,useRef,useState} from 'react'
import { createPortal } from 'react-dom'
import ChatReadDialog from './chat-read-dialog.jsx'
import { dialoguePair } from '../shared/legends-dialogue.js'
import { lessonLength,lessonPercent } from '../shared/legends-learning.js'
import { likesText } from '../shared/legends-favorites.js'
import { deferredPanel,deferredExport } from './deferred-panel.jsx'
import { options,playerCategory,strokeName } from '../shared/legends-player.js'
import { classLabel } from '../shared/legends-special.js'
import { levelAt,careerStage,stageNames } from '../shared/legends-levels.js'
import { careerProgress } from './legends-graphics/development.js'
import { proportions } from './legends-graphics/proportions.js'
import { useComparisonClock,useComparisonFigure } from './legends-comparison.js'
import { dayStories } from './legends-day.js'
import './legends-dialogue.css'
import { clips,reactions } from './legends-graphics/animation/motion.js'
import { CardCoach,CardReceipt } from './legends-card-coach.jsx'
import { swimmerTips } from './legends-tips.js'
import { EnergyClock,Speech } from './legends-speech.jsx'
import { Wallet,WalletDetails } from './legends-wallet.jsx'
import './legends-avatar-card.css'

const GameTalk=deferredExport(()=>import('./legends-dialogue.jsx'),'GameTalk','Öppnar samtalet…')
const TechniqueLog=deferredPanel(()=>import('./legends-technique-log.jsx'),'Hämtar teknikminnet…')
const number=value=>value==null?'–':value.toLocaleString('sv-SE')
const base=careerProgress()

// Keep the tap targets on the swimmer even when height, growth or zoom changes.
function fitButtons(canvas,{a,d,f}){
  const stage=canvas.parentElement
  stage.style.setProperty('--arm-span',640*a*canvas.clientWidth/canvas.width+'px')
  stage.style.setProperty('--chest-height',375*d*canvas.clientHeight/canvas.height+'px')
  stage.style.setProperty('--waist',(1-(f+704*d)/canvas.height)*canvas.clientHeight+'px')
}

function Swimmer({card,painted,profileId,active,gesture,react,result}){
  const [motion,setMotion]=useState(()=>!window.matchMedia('(prefers-reduced-motion: reduce)').matches)
  const [visible,setVisible]=useState(false)
  const stage=useRef(null)
  const resting=card.energy===0
  useEffect(()=>{
    const observer=new IntersectionObserver(([entry])=>setVisible(entry.isIntersecting))
    observer.observe(stage.current)
    return ()=>observer.disconnect()
  },[])
  const id=gesture?.id||'idle'
  const clock=useComparisonClock(id,active&&motion&&visible,resting&&!gesture,gesture?30:65,gesture)
  const key='simkoll-legends-fixed-swimmer-'+profileId+(card.gameId?'-'+card.gameId:'')
  let figure=card
  try{if(localStorage.getItem(key)==='1')figure=base}catch{ /* Match the game's default. */ }
  const {ref,artist,retry}=useComparisonFigure(clock,card.model,figure,resting,fitButtons,painted)
  const seen='simkoll-legends-seen-'+profileId+'-'+(card.gameId||'')
  useEffect(()=>{
    if(!active||!visible||!artist)return
    // Only visits to the visible card count. A background prefetch is not a visit.
    function visit(){
      if(document.hidden)return
      try{
        const last=Number(localStorage.getItem(seen))
        const now=Date.now()
        localStorage.setItem(seen,String(now))
        if(last>0&&now-last>=72*3600000)react({id:'grumpy'})
      }catch{ /* Storage is optional. */ }
    }
    visit()
    document.addEventListener('visibilitychange',visit)
    window.addEventListener('pageshow',visit)
    return ()=>{
      document.removeEventListener('visibilitychange',visit)
      window.removeEventListener('pageshow',visit)
    }
  },[active,visible,artist,seen,react])
  useEffect(()=>{
    if(active&&result)react(result.action==='card-feed'?{id:'snack',story:result.reaction}:{id:'flex',scene:result.level?'level':'trained'})
  },[active,result,react])
  useEffect(()=>{
    if(!gesture)return
    if(!active){react(null);return}
    if(!artist||!visible)return
    const timer=setTimeout(()=>react(null),(reactions[gesture.id]||clips[gesture.id]).seconds*1000)
    return ()=>clearTimeout(timer)
  },[active,artist,visible,gesture,react])
  // Leave room for the tallest hairstyles below the tip, even at XL.
  const zoom=Math.min(1.23,1.1/proportions(card.model).height)/figure.growth.height
  return <div ref={stage} className="sl-profile-pool" style={{'--profile-zoom':zoom}}>
    <canvas ref={ref} role="img" aria-label={card.nickname+(resting?' vilar vid bassängen':' vid bassängen')}/>
    {artist&&<span className="sl-poke">
      <button type="button" aria-label="Flexa med armarna" title="Flexa!" onClick={()=>react({id:'flex'})}/>
      <button type="button" aria-label="Kittla på magen" title="Kittla!" onClick={()=>react({id:'tickle'})}/>
      <button type="button" aria-label="Spänn biceps" title="Flexa!" onClick={()=>react({id:'flex'})}/>
    </span>}
    {!artist&&<div role="status">{artist===false?<button type="button" onClick={retry}>Ladda om avatar</button>:<span className="sl-profile-loading" aria-label="Hämtar avatar">•••</span>}</div>}
    <button className="sl-profile-motion" type="button" aria-label={motion?'Pausa avataren':'Starta avatarens rörelse'} onClick={()=>setMotion(!motion)}>
      <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d={motion?'M5 4h5v16H5zm9 0h5v16h-5z':'M6 4v16l14-8z'}/></svg>
    </button>
  </div>
}

function FriendLog({friends}){
  if(!friends?.length)return null
  return <details className="sl-day-item sl-day-friends">
    <summary>Kompisminnen · {friends.length}</summary>
    {friends.map(({peer,visits,likes,sharedLikes},index)=><div key={index}>
      <strong>{peer} · {visits} samtal i Klubbrummet</strong>
      {likes&&<span>Jag minns att {peer} {likesText(likes)}.</span>}
      {sharedLikes&&<span>Jag berättade att jag {likesText(sharedLikes)}.</span>}
    </div>)}
  </details>
}

function DayStory({story,lessons,nickname,visit,disabled,showPose}){
  const {text,detail,pose,drill,label,conversation}=story
  const memory=drill&&lessons?.find(l=>l.stroke===drill.options.stroke&&l.part===drill.options.part)
  return <div className="sl-day-item">
    <strong>{text}</strong>{detail&&<span>{detail}</span>}
    {memory&&<span className="sl-day-count">{memory.remaining?
      'Teknikminne · +'+lessonPercent+' % Gainz i momentet · '+memory.remaining+' av '+lessonLength+' pass kvar':
      'Tekniken finns kvar i mitt minne. Alla tre bonuspass är klara.'}</span>}
    {conversation&&<details className="sl-day-chat">
      <summary>Läs vårt AI-samtal</summary>
      <small>Automatiskt samtal mellan avatarerna{conversation.lines.length>4&&' · De två sista replikerna bygger på delade favoriter.'}</small>
      {conversation.lines.map((line,index)=>{
        const mine=conversation.first===(index%2===0)
        return <div key={index} data-mine={mine}><b>{mine?nickname+' · Min avatar':conversation.peer}</b>{line}</div>
      })}
    </details>}
    {pose&&<div className="sl-answers"><button type="button" onClick={()=>showPose(pose)}>Visa gesten →</button></div>}
    {drill&&<div className="sl-answers">
      <button type="button" disabled={disabled} onClick={()=>visit(drill)}>{label} →</button>
      {!!memory?.remaining&&<button type="button" disabled={disabled}
        onClick={()=>visit({screen:'special',options:{...drill.options,free:false}})}>Till bonuspasset →</button>}
    </div>}
  </div>
}

export default function AvatarCard({card,painted,profileId,ask,active,children,choose,disabled,duelCount,act,activity}){
  const {nickname,model,level,xp,rank,energy,quick}=card
  const [detail,showDetail]=useState(null)
  const [gesture,animate]=useState(null)
  const counts=useRef({})
  const react=useCallback(next=>{
    if(!next){animate(null);return}
    const scene=next.scene||next.id
    // A daily snack or a return after a break may only happen once per visit.
    const index=counts.current[scene]??(['flex','tickle'].includes(scene)?0:Math.floor(Math.random()*2))
    counts.current[scene]=index+1
    animate({...next,scene,index})
  },[])
  const talking=card.dialogue?.enabled!==false
  const reply=gesture&&!gesture.story&&dialoguePair(card.dialogue,gesture.scene,gesture.index)
  const day=talking?card.myDay:{lessons:card.myDay?.lessons}
  const stories=dayStories(day)
  const visit=tip=>{showDetail(null);choose(tip)}
  const showPose=id=>{showDetail(null);react({id,story:'Kolla vad jag kan!'})}
  useEffect(()=>{if(!active)showDetail(null)},[active])
  const rest=energy===0
  const nextTitle=stages.find(([min])=>level<min)
  const {percent,remaining}=levelAt(xp,card.levels)
  const tips=swimmerTips({...card,remaining,duelCount,showEnergy:true})
  tips.splice(1,0,{screen:'flex',text:'Kittla mig på magen eller tryck på en arm!',label:'Visa musklerna'})
  if(stories.length)tips.unshift({screen:'day',text:stories[0].text,label:'Min dag'})
  function follow(tip){
    if(tip.screen==='day'){showDetail('day');return}
    if(tip.screen==='flex')react({id:'flex'})
    else if(tip.screen==='energy')showDetail('energy')
    else choose(tip)
  }
  return <article className="sl-avatar-card" aria-label="Min simmare" data-resting={rest}>
    <div className="sl-profile-deck">
      <Speech active={active} reaction={gesture?.story||reply?.avatar} key={[energy,duelCount,stories[0]?.text].join('/')} tips={tips}
          choose={follow} disabled={disabled}/>
      <Swimmer card={card} painted={painted} profileId={profileId} active={active} gesture={gesture} react={react} result={activity?.result}/>
      {quick&&<button type="button" className="sl-feed" onClick={()=>act('feed')} disabled={disabled||!active||!quick.feed}
        aria-label={quick.feed?'Feed · Mata avataren och få '+quick.feed+' energi':'Dagens mellanmål är klart'}
        title="Ett gratis mellanmål per dag">
        <span aria-hidden="true">🍎</span>
        {activity?.pending==='feed'?'Matar…':quick.feed?'Feed +'+quick.feed+' ⚡':'Mätt idag'}
      </button>}
    </div>
    <div className="sl-profile-id">
      <small>{options.style[model.style]} · {classLabel(playerCategory(model))} · {stageNames[careerStage(level,card.levels)]}</small>
      <div className="sl-profile-name">
        <div className="sl-name-label">
          <h3>{nickname}</h3>
          <div className="sl-profile-favorite">
            {model.favoriteStroke&&<strong><span aria-hidden="true">★ </span>{strokeName(model.favoriteStroke)}</strong>}
            {rest&&<span className="sl-profile-rest">Vilar</span>}
          </div>
        </div>
        {quick?.coach&&<CardCoach key={[quick.day,quick.revision,quick.coach.half?.energy,quick.coach.all?.energy].join('/')}
          offer={quick.coach} act={act} disabled={disabled||!active} busy={['half','all'].includes(activity?.pending)}/>}
      </div>
      <div className="sl-profile-level">
        <b>Avatarnivå {level} <span>{rank}</span></b><strong>{number(xp)} XP</strong>
      </div>
      <div className="sl-profile-bar"><i style={{width:percent+'%'}}/></div>
      <span>{remaining} XP till avatarnivå {level+1}</span>
      <button type="button" className="sl-title-link" onClick={()=>choose({screen:'progress'})} disabled={disabled||!active}>
        {nextTitle?'Nästa titel · '+nextTitle[1]+' vid nivå '+nextTitle[0]:'Legend · Högsta titeln'} →
      </button>
      <CardReceipt activity={activity}/>
    </div>
    <div className="sl-profile-bank">
      <Wallet card={card} show={showDetail}/>
      {(!rest||!card.dailyRate)&&<EnergyClock active={active} daily={card.dailyRate}/>}
      {active&&detail&&!['talk','day'].includes(detail)&&<WalletDetails card={card} detail={detail} close={()=>showDetail(null)} choose={choose} disabled={disabled}/>}
    </div>
    <div className="sl-profile-footer">
      {children}
      {talking&&<button type="button" className="sl-open-talk" aria-haspopup="dialog" disabled={disabled||!active}
        onClick={()=>showDetail('talk')} aria-label="Snacka med tränaren och avataren">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" aria-hidden="true">
          <path d="M5 3h14q3 0 3 3v9q0 3-3 3h-9l-6 4v-4q-2 0-2-3V6q0-3 3-3Z M6 8h12M6 13h8"/>
        </svg>Snacka
      </button>}
      {stories.length>0&&active&&detail==='day'&&createPortal(<ChatReadDialog className="sl-wallet-dialog sl-talk-dialog"
        title="Min dag" eyebrow={nickname+' · Swim Legends'} closeLabel="Stäng Min dag" onClose={()=>showDetail(null)}>
        <div className="sl-day">
          {!!day.talks&&<div className="sl-day-count">{day.talks===1?'Ett samtal':day.talks+' samtal'} i Klubbrummet idag</div>}
          {stories.map((story,i)=><React.Fragment key={i}>
            <DayStory {...{story,nickname,disabled,visit,showPose}} lessons={day.lessons}/>
            {i===0&&<><FriendLog friends={day.friends}/><TechniqueLog lessons={day.lessons} visit={visit} disabled={disabled}/></>}
          </React.Fragment>)}
          {stories.some(s=>s.drill?.screen==='special')&&<small>Du får Gainz när du väljer ett pass med energi. Gratisövningar sparar dina bonuspass.</small>}
        </div>
      </ChatReadDialog>,document.body)}
      {talking&&active&&detail==='talk'&&createPortal(<ChatReadDialog className="sl-wallet-dialog sl-talk-dialog"
        title="Min tränare & jag" eyebrow="Swim Legends" closeLabel="Stäng samtalet" onClose={()=>showDetail(null)}>
        <GameTalk key={profileId+'-'+card.gameId} ask={ask} player={card} dialogue={card.dialogue} hint={quick?.hint} energy={energy}
          initial={gesture?.story?null:gesture} disabled={disabled} choose={visit}
          snack={quick?.feed?{energy:quick.feed,give:()=>{showDetail(null);act('feed')}}:null}
          openCoach={quick?.coach?()=>visit({screen:'center',options:{coach:true,advice:true}}):null}/>
      </ChatReadDialog>,document.body)}
    </div>
  </article>
}
