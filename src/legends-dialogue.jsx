import React,{lazy,Suspense,useContext,useState} from 'react'
import { dialoguePair,drillScene } from '../shared/legends-dialogue.js'
import { directions,savedSeconds } from '../shared/legends-special.js'
import { strokeName } from '../shared/legends-player.js'
import { StudioContext,usePublished } from './legends-studio-context.js'
import coach from './legends-graphics/coach.webp'
import './legends-dialogue.css'

const LiveChat=lazy(()=>import('./legends-live-chat.jsx'))
const Face=lazy(()=>import('./legends-illustration.jsx').then(module=>({default:module.Illustration})))

export function DialogueLines({pair,model,nickname,fact}){
  if(!pair)return null
  return <div className="sl-lines" aria-live="polite" aria-atomic="true">
    {pair.coach&&<div><img src={coach} alt="" width="56" height="56"/>
      <div><b>Min tränare</b>{pair.coach}{fact&&<span>{fact}</span>}</div>
    </div>}
    {pair.avatar&&<div className="sl-avatar-line"><div className="sl-face" aria-hidden="true"><Suspense fallback={null}><Face model={model} view="face"/></Suspense></div>
      <div><b>{nickname||'Min avatar'}</b>{pair.avatar}</div>
    </div>}
  </div>
}

// Facts are scoped to this player's game. They come from the same forecast
// as Min tränare. The language model cannot choose an action or a destination.
export function GameTalk({player,dialogue,energy,hint,initial,disabled,choose,openCoach,snack,ask}){
  const {ask:askInGame}=useContext(StudioContext)
  const send=ask||askInGame
  const [live,setLive]=useState(false)
  const [reply,answer]=useState({key:initial?.scene,index:initial?.index||0})
  const {model,nickname}=player
  const {kind,distance,pool,label,saved,stroke,mode,part}=hint||{}
  const focus=drillScene(part)
  const topic=energy===0?'rest':hint&&!kind?'goal':focus
  const key=reply.key||topic
  const goal=distance?distance+' m '+strokeName(stroke).toLowerCase()+' · '+pool+' m bana':directions[kind]
  const turns=part==='turn'&&distance>pool?distance/pool-1:0
  const reason=turns?'Du vänder '+(turns===1?'en gång':turns+' gånger')+' i loppet. ':''
  const why=saved?reason+'Med spelenergi på '+(part==='turn'?'vändningar':part==='start'?'starter':label.toLowerCase())+
    ' kan du enligt prognosen kapa '+savedSeconds(saved)+' på '+distance+' m.':
    !kind?'När du väljer ett spelmål kan jag anpassa nästa pass efter det.':
    kind==='friends'?'Du kan köra lagkapp med klubben utan att använda energi.':
    kind==='avatar'?'Du samlar XP när din avatar får Gainz.':
    'Vi tar en del av tekniken du har tränat minst på i spelet.'
  const pair=dialoguePair(dialogue,key,reply.index)
  const respond=next=>answer({key:next,index:key===next?reply.index+1:Math.floor(Math.random()*2)})
  const drill=part?{screen:'special',options:{stroke,part,free:true}}:{screen:'center',options:{mode,free:true,advice:true}}
  const modes=send&&<div className="sl-chat-tabs" role="group" aria-label="Samtalsläge">
    <button type="button" aria-pressed={!live} onClick={()=>setLive(false)}>Snabbsvar</button>
    <button type="button" aria-pressed={live} onClick={()=>setLive(true)}>Fri chatt · AI</button>
  </div>
  if(send&&live)return <div className="sl-talk">{modes}
    <Suspense fallback={<p role="status">Öppnar chatten…</p>}>
      <LiveChat key={player.gameId} gameId={player.gameId} ask={send} model={model} nickname={nickname} Lines={DialogueLines}/>
    </Suspense>
  </div>
  return <div className="sl-talk">{modes}
    <div className="sl-topic">{goal?'Mitt mål · '+goal:'Swim Legends · Vid bassängen'}</div>
    <DialogueLines {...{pair,model,nickname}} fact={reply.why?why:key===focus&&label?'Mitt tips · '+label:null}/>
    <div className="sl-answers" role="group" aria-label="Välj ett svar">
      {hint&&key===topic&&!reply.why&&<button type="button" disabled={disabled} onClick={()=>answer({key:topic,why:true,index:reply.index+1})}>
        {!kind?'Varför välja mål?':topic==='turn'?'Varför vändningar?':topic==='start'?'Varför starter?':'Varför den övningen?'}</button>}
      <button type="button" disabled={disabled} onClick={()=>respond('pep')}>{key==='pep'?'Lite mer pepp!':'Peppa mig!'}</button>
      {key!=='start'&&<button type="button" disabled={disabled} onClick={()=>respond('start')}>Tips om starten</button>}
      {key!=='turn'&&<button type="button" disabled={disabled} onClick={()=>respond('turn')}>Tips om vändningar</button>}
      {key!==topic&&<button type="button" disabled={disabled} onClick={()=>respond(topic)}>Dagens förslag</button>}
      {snack&&<button type="button" disabled={disabled} onClick={snack.give}>Ge ett äpple · +{snack.energy} energi</button>}
    </div>
    <div className="sl-answers">
      {openCoach&&<button type="button" disabled={disabled} onClick={openCoach}>Min tränare →</button>}
      {['start','turn'].includes(key)&&<button type="button" disabled={disabled} onClick={()=>choose({screen:'special',options:{
        stroke:stroke||model.favoriteStroke||'freestyle',part:key,free:true}})}>
        Öva {key==='start'?'start':'vändning'} gratis →</button>}
      {!['start','turn'].includes(key)&&label&&<button type="button" disabled={disabled} onClick={()=>choose(drill)}>Öva gratis · {label} →</button>}
    </div>
    {reply.why&&!!saved&&<small>Gratisövningar ger inga Gainz eller XP.</small>}
  </div>
}

export function FinishLines({player,scene}){
  const config=usePublished('dialogue')?.value
  const [index]=useState(()=>Math.floor(Math.random()*2))
  return <DialogueLines pair={dialoguePair(config,scene,index)} model={player.model} nickname={player.nickname}/>
}
