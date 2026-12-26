import React,{useEffect,useRef,useState} from 'react'
import { eventsByKey } from '../shared/legends-monitor.js'
import { eventLabel,kmTime } from '../shared/legends-km-engine.js'
import { shortDate } from '../shared/legends-tour-season.js'
import { headline,kind,eventStatus } from './legends-news-copy.js'
import { Illustration } from './legends-illustration.jsx'
import './legends-news-strip.css'

function Emblem({item}){
  if(item?.story)return <span className="kn-portrait" aria-hidden="true">
    <Illustration model={item.model} view="face"/>
    <i>★</i>
  </span>
  if(item?.event){
    const {date}=item.event
    return <time dateTime={date} className="kn-date">
      <b>{Number(date.slice(-2))}</b>{shortDate(date).split(' ')[1].replace('.','')}
    </time>
  }
  return <svg viewBox="0 0 32 32" fill="none" stroke="currentColor" strokeLinejoin="round" strokeWidth="2" aria-hidden="true">
    <path d="M25 25V5H4v20a3 3 0 0 0 3 3h21a3 3 0 0 0 3-3V12h-6m0 13a3 3 0 0 0 3 3"/>
    <path d="M9 10h11m-5 5h5m-5 4h5M9 23h11M9 15h3v4H9Z"/>
  </svg>
}

function briefText(item,joined,feed){
  if(!joined)return ['Gå med i Klubbrummet','Se gruppens pers och tävlingar i spelet']
  if(!feed)return ['Hämtar spelnyheter…','Öppna Klubbrummet']
  if(!item)return [feed.error?'Öppna Klubb News':'Vem sätter nästa pers?',
    feed.error?'Kunde inte hämta förhandsvisningen':'Här visas höjdpunkter från KM och Sverigetouren']
  const {story,event,mine}=item
  if(event)return [event.title,kind[event.kind]+' i spelet · '+eventStatus(event)]
  const date=story.date===feed.today?'Idag':shortDate(story.date)
  return [(mine?'Du':story.nickname)+' '+headline(story,mine),
    eventLabel(eventsByKey[story.key])+' · '+kmTime(story.total)+' · '+(story.simulated?'Simulerat':date)]
}

export default function NewsStrip({player,day,tour,save,go}){
  const demo=!save
  const joined=demo||!!player.joined
  const [feed,setFeed]=useState(null)
  const [index,select]=useState(0)
  const latest=useRef()
  useEffect(()=>{latest.current={save,player}},[save,player])
  useEffect(()=>{
    if(!joined)return
    let active=true
    async function read(){
      const {save,player}=latest.current
      if(save)return save({action:'club-news',preview:true,gameId:player.gameId})
      const {practicePreview}=await import('./legends-club-demo.js')
      return practicePreview(player,day,tour)
    }
    read().then(result=>{
      if(active)setFeed(Array.isArray(result?.items)?result:{error:true})
    }).catch(()=>{if(active)setFeed({error:true})})
    return ()=>{active=false}
  },[joined,day,demo,tour])
  const items=joined&&feed?.items||[]
  const at=index%Math.max(1,items.length)
  const item=items[at]
  const [title,detail]=briefText(item,joined,feed)
  return <section className="kn-brief" aria-label="Klubb News i Swim Legends">
    <button className="kn-read" type="button" onClick={()=>go('club',{panel:'news',agenda:!!item?.event})}>
      <Emblem item={item}/>
      <span className="kn-text" aria-live="polite" aria-atomic="true">
        <span className="kn-brand">Klubb <em>News</em>
          <small>{demo?'Exempel':'Swim Legends'}</small>
        </span>
        <strong>{title}</strong>
        <span>{detail}</span>
      </span>
      {items.length<=1&&<span className="kn-arrow" aria-hidden="true">→</span>}
    </button>
    {items.length>1&&<button type="button" className="kn-next" aria-label="Nästa nyhet"
      onClick={()=>select((at+1)%items.length)}>
      <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="m7 4 6 6-6 6"/></svg>
      <span aria-hidden="true">{items.map((_,i)=><i key={i} data-active={i===at}/>)}</span>
    </button>}
  </section>
}
