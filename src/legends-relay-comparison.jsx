import React,{useEffect,useState} from 'react'
import { Clip } from './legends-relay-review.jsx'
import { replayPair } from './legends-arena/history.js'
import { relayAnalysis,exchangeQuestion,seconds } from './legends-arena/relay.js'
import { strokeName } from '../shared/legends-player.js'
import { Illustration } from './legends-illustration.jsx'

export default function Compare({request,before,after,initial,back}){
  const [index,choose]=useState(initial)
  const [pair,setPair]=useState(null)
  const [error,setError]=useState('')
  const [attempt,retry]=useState(0)
  useEffect(()=>{
    let active=true
    setError('')
    replayPair(request,before,after).then(p=>{
      if(active)setPair(p.map(({key,race,team},i)=>({
        key,race,team:{...team,name:i?'Nu':'Då',color:i?0:1},changes:relayAnalysis(team).changes
      })))
    })
      .catch(e=>{if(active)setError(e.message||'Kunde inte hämta loppen.')})
    return ()=>{active=false}
  },[request,before,after,attempt])
  const header=<div className="lh-return"><button type="button" onClick={back}>← Historik</button>
    <h3>Då och nu · {after.team.name}</h3></div>
  if(!pair)return <>{header}<div className="lh-message">{error?<><p role="alert">{error}</p>
    <button type="button" onClick={()=>retry(n=>n+1)}>Försök igen</button></>:<p role="status">Hämtar de två loppen…</p>}</div></>
  const views=pair.map(({key,race,team,changes})=>({key,race,team,change:changes[index]}))
  const diff=views[1].change.delay-views[0].change.delay
  return <>{header}
    <div className="lr-review lh-comparison">
      <Clip views={views} selection={index}/>
      <aside>
        <div className="lh-sources">{[before,after].map((r,i)=><div key={r.key}>
          <b>{i?'Nu':'Då'} · {r.date}</b><span>{r.title} · {r.round} · Bana {r.lane}</span>
        </div>)}</div>
        <div className="lr-changes" role="group" aria-label="Välj växling för jämförelsen">
          {pair[1].changes.map(({incoming:a,outgoing:b},i)=>
            <button type="button" key={i} aria-pressed={i===index} onClick={e=>{
              choose(i)
              const clip=e.currentTarget.closest('.lr-review').querySelector('.lr-clip')
              if(clip.getBoundingClientRect().top<0)clip.scrollIntoView({block:'start'})
            }}>
              <span className="lr-duo"><Illustration model={a.model} view="face"/><Illustration model={b.model} view="face"/></span>
              <span className="lr-pair"><b>{a.name} → {b.name}</b><span>{strokeName(a.strokes[0])} → {strokeName(b.strokes[0])}</span></span>
            </button>)}
        </div>
        <div className="lr-steady" aria-live="polite">{diff===0?'Bytet tog lika lång tid i båda loppen.':
          <>Växling {index+1} var <b>{seconds(Math.abs(diff))} {diff<0?'kortare':'längre'}</b> i det senare loppet.</>}</div>
        <div className="lr-learn"><small>Prata ihop er</small><p>{exchangeQuestion(views[1].change)}</p>
          <div>Tiderna kommer från de två sparade spelloppen. Båda repriserna möts när handen når väggen.</div>
        </div>
      </aside>
    </div>
  </>
}
