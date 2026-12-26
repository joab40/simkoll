import React,{useState} from 'react'
import { clubAgenda,clubHighlights } from '../shared/legends-news.js'
import { eventsByKey } from '../shared/legends-monitor.js'
import { eventLabel,kmTime } from '../shared/legends-km-engine.js'
import { shortDate,tourDay } from '../shared/legends-tour-season.js'
import { planningAddDays,planningMonday } from '../shared/weekly-planning.js'
import { playerCategory } from '../shared/legends-player.js'
import { Illustration } from './legends-illustration.jsx'
import './legends-news.css'

// Only called from the isolated practice room. The sample KM opens the
// same meet as the KM tab, and the tour follows the coach's preview date.
export function practiceNews({people,board},today=tourDay(),tour){
  const examples=[
    ['25-100-medley',7210,110,1,2],['25-50-breaststroke',3107,58,0,1],
    ['25-100-freestyle',5368,17,0,2],['50-100-backstroke',6834,0,2,1],
    ['25-200-freestyle',12635,85,3,3],['50-50-butterfly',3065,0,4,4],
  ]
  const roster=examples.map(([key,total,delta,days,place],i)=>{
    const {id,nickname,model}=people[i]
    const race={key,total,raceClass:playerCategory(model),stage:'youth',source:'KM'}
    const results=[{...race,place,source:'Sundsvall Cup',date:planningAddDays(today,-days),simulated:i===4}]
    if(delta)results.push({...race,total:total+delta,date:planningAddDays(today,-40)})
    return {id,nickname,results}
  })
  const line=key=>({'25-50-breaststroke':3119,'25-100-freestyle':5346})[key]
  const meets=[{id:'sample',title:'Simkoll Cup',venue:'Himlabadet',pool:25,meet_date:today,status:'open',entry_mode:'self'}]
  return {today,stories:clubHighlights(roster,today,line),events:clubAgenda(today,meets,{...board,week_start:planningMonday(today)},tour)}
}

const seconds=n=>(Math.abs(n)/100).toFixed(2).replace('.',',')+' s'
const medals=['','Guld','Silver','Brons']
const filters={all:'Alla',improvement:'Pers',line:'Rekord',place:'Pallen'}
const kind={tour:'Sverigetouren',km:'KM',relay:'Lagkapp'}
function headline({line,place,improvement}){
  if(line?.gap<0)return improvement&&line.gap+improvement<0?'sänkte sitt pers igen!':'slog klubbrekordet!'
  if(line)return line.gap===0?'tangerade klubbrekordet!':'är nära klubbrekordet'
  if(improvement)return 'satte nytt pers!'
  if(place)return 'tog '+medals[place].toLowerCase()+'!'
  return 'visar fin form'
}

function Story({story,person,mine,lead,today}){
  const {key,nickname,date,source,total,place,points,improvement,line,simulated}=story
  const event=eventsByKey[key]
  return <article className={lead?'kn-lead':'kn-story'} data-record={line?.gap<=0}>
    {person&&<div className="kn-avatar"><Illustration model={person.model} view={lead?'stage':'face'}/></div>}
    <div className="kn-copy">
      <div className="kn-source">
        <time dateTime={date}>{date===today?'Idag':shortDate(date)}</time> · {source}{simulated&&' · Simulerat'}
      </div>
      <h4>{mine?'Du':nickname} {headline(story)}</h4>
      <div className="kn-event">{eventLabel(event)} · {event.pool} m bassäng</div>
      <div className="kn-score"><strong>{kmTime(total)}</strong>{points!=null&&<span>{points} AQUA</span>}</div>
      {line&&<div className="kn-line">
        {line.gap===0?'Lika med':seconds(line.gap)+(line.gap<0?' under':' från')}{' '}
        {line.level==='KJR'?'juniorrekordet':'seniorrekordet'} på {kmTime(line.time)}
      </div>}
      <div className="kn-tags">
        {improvement&&<span>Pers med {seconds(improvement)}</span>}
        {place&&<span data-place={place}>{medals[place]}</span>}
        {story.bestAqua&&!improvement&&!place&&!line&&<span>Bästa AQUA på 30 dagar</span>}
      </div>
    </div>
  </article>
}

function Agenda({events,openEvent,openTour,busy}){
  return <section className="kn-agenda" aria-label="På gång">
    <h3><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
      <rect x="3" y="5" width="18" height="16" rx="3"/><path d="M7 3v4m10-4v4M3 10h18m-13 5h2m4 0h2"/>
    </svg>På gång</h3>
    {!events.length&&<p>Inga tävlingar eller lagkapper är planerade just nu.</p>}
    {events.map(item=>{
      const {id,title,date,pool,venue,status,closes}=item
      const clickable=openEvent&&(item.kind!=='tour'||openTour)
      const Tag=clickable?'button':'div'
      return <Tag key={item.kind+id} className="kn-meet" {...(clickable&&{type:'button',disabled:busy,onClick:()=>openEvent(item)})}>
        <time dateTime={date}><b>{Number(date.slice(-2))}</b>{shortDate(date).split(' ')[1].replace('.','')}</time>
        <span>
          <small>{kind[item.kind]}{venue&&' · '+venue}{pool&&' · '+pool+' m'}</small>
          <strong>{title}</strong>
          <small data-open={!!closes||item.kind==='relay'||status==='Anmälan öppen'}>
            {item.kind==='relay'?'Till söndag 23.59':closes?'Öppet till '+shortDate(closes):status}
          </small>
        </span>
        {clickable&&<i aria-hidden="true">→</i>}
      </Tag>
    })}
  </section>
}

export default function ClubNews({news,people,me,...links}){
  const {today,stories,events,recordsFrom}=news
  const [filter,select]=useState('all')
  const [count,show]=useState(6)
  const [agenda,toggle]=useState(false)
  const visible=filter==='all'?stories:stories.filter(s=>s[filter])
  const roster=new Map(people.map(p=>[p.id,p]))
  return <section className="sl-news" aria-label="Klubb News" data-agenda={stories.length?agenda:'empty'}>
    <header>
      <h3>Klubb <em>News</em></h3>
      {!!stories.length&&<button type="button" className="kn-switch" aria-pressed={agenda} onClick={()=>toggle(!agenda)}>
        {agenda?'← Resultat':'På gång →'}
      </button>}
      {!!stories.length&&<div className="lc-toggle" role="group" aria-label="Filtrera nyheter">
        {Object.entries(filters).map(([id,label])=><button type="button" key={id} aria-pressed={filter===id}
          onClick={()=>{select(id);show(6);toggle(false)}}>{label}</button>)}
      </div>}
    </header>
    <div className="kn-layout">
      <div className="kn-feed">
        {!visible.length&&<div className="kn-empty">
          <h3>{stories.length?'Inga träffar de senaste 30 dagarna':'Vem sätter nästa pers?'}</h3>
          <p>{stories.length?'Välj Alla för att se gruppens höjdpunkter.':'Här dyker gruppens höjdpunkter upp när avatarerna tävlar i KM och Sverigetouren.'}</p>
        </div>}
        {visible.slice(0,count).map((story,i)=><Story key={[story.id,story.date,story.key].join('/')}
          story={story} lead={!i} person={roster.get(story.id)} mine={me===story.id} today={today}/>)}
        {visible.length>count&&<button type="button" onClick={()=>show(count+6)}>Visa fler nyheter ↓</button>}
        <details><summary>Så väljs nyheterna</summary>
          <p>Här ser du upp till 60 höjdpunkter från gruppens senaste 30 dagar i Swim Legends. Vi lyfter tävlingspers, medaljer på Sverigetouren och varje simmares bästa AQUA-lopp.</p>
          <p>Vi jämför dagens bästa tid med tidigare tävlingsdagar i samma gren, klass och bassäng. Bara individuella lopp i KM och Sverigetouren räknas{recordsFrom?' från och med '+recordsFrom:''}.</p>
          <p>Nära betyder högst 1 % från klubbrekordet i Rekordboken. Ungdomar och juniorer jämförs med juniorrekordet. Kvalificerade juniorer kan också slå seniorrekordet. Alla resultat gäller spelet.</p>
        </details>
      </div>
      <Agenda events={events} {...links}/>
    </div>
  </section>
}
