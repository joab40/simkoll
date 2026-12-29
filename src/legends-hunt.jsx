import React from 'react'
import { options,strokeName } from '../shared/legends-player.js'
import { huntWeek,huntTarget,personalLimit } from '../shared/legends-hunt.js'
import { planningAddDays } from '../shared/weekly-planning.js'
import { Cap } from './legends-wardrobe.jsx'
import './legends-hunt.css'

const awards=[
  ['bronze','Brons','3 av 4 i takt'],
  ['silver','Silver','Slå spöket'],
  ['gold','Guld','Perfekt uppgång'],
]

function Medal(){
  return <svg viewBox="0 0 36 40" aria-hidden="true">
    <path d="M3 1h11l7 14-9 5zM22 1h11l-9 19-9-5z" fill="#47bafa"/>
    <path d="M9 1h3l7 14h-3zM27 1h-3l-7 14h3z" fill="#fff" opacity=".8"/>
    <circle cx="18" cy="24" r="14" fill="currentColor" stroke="#fff" strokeWidth="1.3"/>
    <circle cx="18" cy="24" r="11" fill="none" stroke="#001335" opacity=".3"/>
    <path d="M18 15l2.8 5.6 6.2 1-4.5 4.3 1 6.1-5.5-2.9-5.5 2.9 1-6.1L9 21.6l6.2-1Z" fill="#071b33" opacity=".8"/>
  </svg>
}

export function HuntLink({event,day,open,disabled}){
  const {stroke,cap,medals=[],rounds}=event??huntWeek(day)
  return <button type="button" className="hunt-link" disabled={disabled} onClick={open}>
    <Cap id={cap} className="hunt-cap"/>
    <span><b>Veckans teknikjakt</b><small>{strokeName(stroke)} · {rounds?medals.length+' / 3 medaljer':'4 tryck · Gratis'}</small></span>
    <strong>{rounds?'Revansch':'Spela'} <i aria-hidden="true">→</i></strong>
  </button>
}

const short=date=>date.slice(8)*1+'/'+(date.slice(5,7)*1)
export function HuntHeader({hunt,earned,perfectGhost}){
  return <>
    <div className="hunt-title">
      <div><small>Veckans teknikjakt</small><h2>{strokeName(hunt.stroke)}</h2></div>
      <div><b>{short(hunt.week)} – {short(planningAddDays(hunt.week,6))}</b><small>4 tryck · Gratis</small></div>
    </div>
    <div className="hunt-awards" aria-label="Veckans medaljer">
      {awards.map(([id,name,goal])=>{
        const won=hunt.medals.includes(id)
        return <div key={id} data-medal={id} data-won={won} data-new={earned?.includes(id)}>
          <Medal/><span><b>{name}{won?' ✓':''}</b><small>{id==='silver'&&!won&&perfectGhost?'Matcha 400 p':goal}</small></span>
        </div>
      })}
    </div>
  </>
}

export function HuntWin({earned}){
  if(!earned?.length)return null
  const medals=awards.filter(([id])=>earned.includes(id)).map(([,name])=>name.toLowerCase())
  return <div className="hunt-win" role="status">Du tog {medals.join(' + ')}!</div>
}

export function HuntGroup({center:{hunt,teamHunt:team,huntCaps},refresh,openClub,openStudio,locked}){
  const owned=huntCaps.includes(hunt.cap)
  const unlocked=team?.unlocked??[]
  const ready=team&&!team.unavailable
  const complete=team?.total===huntTarget
  return <section className="hunt-group" aria-label="Gruppens utmaning">
    <Cap id={hunt.cap} className="hunt-cap"/>
    <div>
      <h3>{complete?'Gruppmålet klart!':'Gruppens mål'} {ready&&<span>★ {team.total} / {huntTarget}</span>}</h3>
      {ready&&<div className="hunt-track" aria-hidden="true">{Array.from({length:huntTarget},(_,i)=>
        <i key={i} data-full={i<team.total}/>)}</div>}
      {team?.unavailable?<p>Gruppens stjärnor kunde inte hämtas. Du kan fortsätta spela.</p>:
        !team?<p>Gå med i Klubbrummet för att samla stjärnor till mössan {options.cap[hunt.cap]}. Du kan alltid spela själv.</p>:
        <p>{complete?'Ni har låst upp '+options.cap[hunt.cap]+'.':
          'Sätt minst tre tryck i takt för en stjärna till '+options.cap[hunt.cap]+'.'}
          {' '}Dina stjärnor {team.own} / {personalLimit}.{team.demo&&' Testlaget bidrar med tre.'}</p>}
      {unlocked.length>0&&<b className="hunt-unlock" role="status">Ny i Avatarstudion · {unlocked.map(id=>options.cap[id]).join(', ')}</b>}
      <div className="hunt-tools">
        {!team&&<button type="button" disabled={locked} onClick={openClub}>Till Klubbrummet →</button>}
        {(owned||unlocked.length>0)&&<button type="button" disabled={locked} onClick={openStudio}>Mina mössor →</button>}
        {team&&(!complete||!owned)&&<button type="button" disabled={locked} onClick={refresh}>Uppdatera gruppmål ↻</button>}
      </div>
    </div>
  </section>
}

export function HuntHelp({calm}){
  return <details className="qs-help"><summary>Så vinner du medaljer och mössor</summary>
    <p>Tryck på knappen, i bassängen eller med mellanslag när linjen når varje ring. Sista trycket är uppgången. Varje ring ger upp till 100 poäng.</p>
    <p><b>Brons</b> får du för minst tre gröna ringar. <b>Silver</b> får du när du slår ditt senaste poängresultat i samma tempo eller upprepar 400 poäng.
      {' '}<b>Guld</b> får du för fyra gröna ringar med sista trycket högst {calm?33:22} ms från mitten.</p>
    <p>Spöket simmar med dina förra tryck på dagens nivå. Tajmingen avgör poängen. Ditt senaste fullföljda försök blir nästa spöke. Repriser räknas aldrig.</p>
    <p>Varje måndag byts simsättet och medaljjakten börjar om. Sex stjärnor tillsammans i Klubbrummet låser upp veckans mössa. Varje simmare kan bidra med tre. Bara totalsumman visas för gruppen.</p>
    <p>Öppna jakten för att hämta mössan. Om du bidrog med en stjärna kan du även hämta den under de följande tre veckorna. Dina mössor finns kvar i Avatarstudion under Simprylar.</p>
  </details>
}
