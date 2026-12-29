import React,{useEffect,useState} from 'react'
import { clubColors,placement } from '../shared/legends-club.js'
import { kmTime } from '../shared/legends-km-engine.js'
import { currentRound,seasonId,seasonMeet,seasonTable } from '../shared/legends-season.js'
import { planningAddDays,planningMonday } from '../shared/weekly-planning.js'
import { teamBadges } from './legends-team-badges.js'
import { Figure } from './legends-club.jsx'
import { ArenaReplay } from './legends-km-results.jsx'
import { HistoryEntry } from './legends-history-entry.jsx'

export const shortDate=d=>new Date(d+'T12:00Z').toLocaleDateString('sv-SE',{day:'numeric',month:'short',timeZone:'UTC'})
const discipline=(s,i)=>i<s.rounds.length/2?'Fritt':'Medley'
const rival=(pair,id)=>pair.ids.find(t=>t!==id)
function Badge({team}){
  return <svg className="ls-badge" viewBox="0 0 32 30" fill={clubColors[team.color]} aria-hidden="true">
    <path d={teamBadges[team.crest]}/>
  </svg>
}

function Table({season,mine,finished}){
  const rows=seasonTable(season)
  const leaders=rows.filter(t=>t.place===1)
  return <section className="ls-table">
    <div className="km-line km-split"><h3>{finished?'Sluttabell':'Serietabell'}</h3>
      <small>{season.rounds.filter(r=>r.published).length} / {season.rounds.length} klara</small>
    </div>
    {finished&&<div className="ls-gold">{leaders.length>1?'Delad seger':'Serievinnare'} · {leaders.map(row=>row.team.name).join(' & ')}</div>}
    <table aria-label="Lag och poäng i publicerade omgångar">
      <thead><tr><th scope="col" aria-label="Placering">#</th><th scope="col">Lag</th>
        <th scope="col" aria-label="Vinster">V</th><th scope="col" aria-label="Oavgjorda">O</th>
        <th scope="col" aria-label="Förluster">F</th><th scope="col">Poäng</th></tr></thead>
      <tbody>{rows.map(({team,index,place,wins,draws,losses,points,played})=>
        <tr key={index} className={index===mine?'ls-mine':''}>
          <td>{played?place:'–'}</td>
          <th scope="row"><span><Badge team={team}/>{team.name}</span>{index===mine&&<small>Mitt lag</small>}</th>
          <td>{wins}</td><td>{draws}</td><td>{losses}</td><td>{points}</td>
        </tr>)}</tbody>
    </table>
    <p>Vinst 2 p · Oavgjort 1 p · Förlust 0 p</p>
  </section>
}

function ClosestFinish({s,index,heatIndex,open}){
  const finishes=s.rounds.flatMap((r,i)=>r.result.heats.map(({entries:[a,b]},heat)=>({
    i,heat,margin:Math.abs(a.total-b.total),names:[a,b].map(row=>s.teams[row.id].name)
  })))
  const best=finishes.sort((a,b)=>a.margin-b.margin)[0]
  const selected=index===best.i&&heatIndex===best.heat
  return <section className="ls-coach">
    <small>Säsongens jämnaste lopp</small>
    <h3>{best.names.join(' – ')}</h3>
    <p>{discipline(s,best.i)} · {best.margin?(best.margin/100).toFixed(2).replace('.',',')+' s mellan lagen':'På samma hundradel'}</p>
    {!selected&&<button type="button" onClick={()=>open(best.i,best.heat)}>Visa duellen i omgång {best.i+1} →</button>}
  </section>
}

function Squad({team,entry,other,people,medley,me}){
  const points=entry.done?1+Math.sign(other.total-entry.total):null
  return <section className="ls-squad" style={{'--squad':clubColors[team.color]}}>
    <div className="ls-name">
      <Badge team={team}/>
      <div><small>Bana {entry.lane}{me&&team.ids.includes(me)?' · Mitt lag':''}</small><h3>{team.name}</h3></div>
      {points!=null&&<strong>{kmTime(entry.total)}<small>+{points} p</small></strong>}
    </div>
    <div className="ls-lineup">{team.ids.map((id,i)=>{
      const person=people.get(id)
      return <div key={i}>
        {person?<Figure person={person}/>:<span className="lc-figure lc-blank">–</span>}
        <b>{person?.nickname||'Ej synlig'}</b>
        <small>{medley?['Rygg','Bröst','Fjäril','Fritt'][i]:'Sträcka '+(i+1)}</small>
      </div>
    })}</div>
  </section>
}

function Duel({data,index,heatIndex,request}){
  const {season:s,me}=data
  const [snapshot,setSnapshot]=useState(null)
  const [error,setError]=useState('')
  const [attempt,retry]=useState(0)
  const completed=!!s.rounds[index].result
  useEffect(()=>{
    if(!completed)return
    let cancelled=false
    setError('')
    Promise.resolve().then(()=>request({action:'km-get',id:seasonId(s.id,index)}))
      .then(value=>{if(!cancelled)setSnapshot(value)})
      .catch(e=>{if(!cancelled)setError(e.message||'Kunde inte hämta reprisen.')})
    return ()=>{cancelled=true}
  },[completed,index,s.id,request,attempt])
  if(error)return <div role="alert">{error} <button type="button" onClick={()=>retry(attempt+1)}>Försök igen</button></div>
  if(completed&&!snapshot)return <div role="status">Hämtar loppet…</div>
  const meet=snapshot?.meet||seasonMeet(s,index)
  const people=new Map((snapshot?.people||data.people).map(p=>[p.id,p]))
  const event=meet.events[0],heat=meet.heats[heatIndex]
  return <>
    <div className="ls-duel">{heat.entries.map((entry,i)=>
      <Squad key={entry.id} team={event.teams[entry.id]} entry={{...entry,done:heat.done}} other={heat.entries[1-i]}
        medley={event.stroke==='medley'} {...{people,me}}/>)}
      <i aria-hidden="true">VS</i>
    </div>
    <ArenaReplay key={heatIndex} {...{meet,event,heat,people,me}}/>
  </>
}

function Challenge({s,index,pair,coach,demo,mine,send,canPlay}){
  const {from,accepted,ids}=pair
  const invited=from!=null
  const name=t=>s.teams[t].name
  const actor=coach&&demo?(invited?rival(pair,from):ids[0]):mine
  const opponent=rival(pair,actor)
  const able=canPlay&&ids.includes(actor)&&!accepted&&actor!==from
  return <div className="ls-challenge">
    <div><b>{accepted?'✓ Utmaning accepterad':invited?name(from)+' utmanar '+name(rival(pair,from)):'Planerad duell'}</b>
      <p>{accepted?'Båda lagen är med.':invited?'Loppet går även utan svar.':
        able?'Utmana laget inför ert möte. Datumet ligger kvar.':'Tränaren startar loppet på tävlingsdagen eller senare.'}</p>
    </div>
    {able&&<button type="button" className={coach?'':'sc-primary'} onClick={()=>send({action:invited?'km-season-accept':'km-season-challenge',
      round:index,opponent,...(coach&&demo?{practiceTeam:actor}:{})})}>
      {invited?'Tacka ja'+(coach?' som '+name(actor):''):'Utmana '+name(opponent)}
    </button>}
  </div>
}

function CoachTools({data,next,demo,edit,send,rest}){
  const {season:s,today,off}=data
  const round=s.rounds[next]
  const [date,setDate]=useState(planningAddDays(round.date,7))
  const missing=s.teams.some(t=>t.ids.includes(null))
  const blocked=missing?'Ersätt saknade simmare i laguppställningen.':
    off.includes(planningMonday(round.date))?'Gruppen har ledigt på tävlingsdagen. Flytta omgången.':
    rest?'Gruppen har vilovecka. Fortsätt nästa vecka.':
    !demo&&round.date>today?'Tidigaste start är '+shortDate(round.date)+'.':''
  const locked=!!round.result
  function confirm(){
    const question=locked?'Publicera alla resultat, repriser och poäng för omgång '+(next+1)+' i Klubbrummet?':
      'Simulera alla dueller i omgång '+(next+1)+'? Resultaten låses. Du kan granska loppen före publicering.'
    if(window.confirm(question))send({action:locked?'km-season-publish':'km-season-run',round:next})
  }
  return <section className="ls-coach">
    <small>Tränare · Omgång {next+1}</small>
    <p>{locked?'Se loppen i 3D. Endast tränare kan se resultaten tills du publicerar.':blocked||
      'Alla dueller körs en gång. Granska sedan loppen före publicering.'}</p>
    <button className="sc-primary" type="button" disabled={!locked&&!!blocked} onClick={confirm}>
      {locked?'Publicera resultat':'Simulera omgång '+(next+1)} →
    </button>
    {!locked&&<>
      <button type="button" onClick={edit}>Ändra laguppställning</button>
      <details>
        <summary>Flytta tävlingsdag</summary>
        <p>Även följande omgångar flyttas. Utmaningarna följer med.</p>
        <label>Nytt datum<input type="date" min={planningAddDays(round.date,1)} value={date} onChange={e=>setDate(e.target.value)}/></label>
        <button type="button" disabled={date<=round.date} onClick={()=>send({action:'km-season-move',date})}>Flytta omgångar</button>
      </details>
    </>}
  </section>
}

export function SeriesBoard({data,coach,demo,send,request,edit}){
  const {season:s,me,off,today,groups}=data
  const {rounds,teams}=s
  const next=currentRound(s)
  const finished=next===-1
  const mine=me?placement(teams,me)?.team:undefined
  const [index,select]=useState(finished?rounds.length-1:next)
  const [picked,pick]=useState(null)
  const r=rounds[index]
  const myTeam=round=>me?placement(round.result?.teams||teams,me)?.team:undefined
  const own=r.pairs.findIndex(p=>p.ids.includes(myTeam(r)))
  const heatIndex=picked??Math.max(0,own)
  const pair=r.pairs[heatIndex]
  const rest=off.includes(planningMonday(today))
  const canPlay=!finished&&!rest&&!rounds[next].result&&!rounds[next].locked&&index>=next&&
    (next>=rounds.length/2||index<rounds.length/2)
  const group=groups.find(g=>g.id===s.group_id)
  const bye=teams.findIndex((_,t)=>!r.pairs.some(p=>p.ids.includes(t)))
  const open=(i,heat=null)=>{select(i);pick(heat)}
  const years=[...new Set([rounds[0].date.slice(0,4),rounds.at(-1).date.slice(0,4)])].join('–')
  return <>
    <header className="ls-banner">
      <small>Lagkappsserien · {s.club_wide&&'Klubblag · '}{group?.name||'Klubbrummet'} · {years}</small>
      <h2>{s.title}</h2>
      <p>{mine==null?teams.length+' lag':teams[mine].name} · 4 × 50 m · 25 m-bassäng</p>
      <div className="ls-timeline" role="group" aria-label="Välj omgång">
        {rounds.map((round,i)=>{
          const team=myTeam(round)
          const match=round.pairs.find(p=>p.ids.includes(team))
          const incoming=!round.published&&!round.locked&&match?.from!=null&&match.from!==team&&!match.accepted
          return <button type="button" key={i} aria-pressed={i===index} onClick={()=>open(i)}>
            <small>{round.published?'✓ ':''}{i+1} · {discipline(s,i)}</small>
            <b>{shortDate(round.date)}</b>
            {team!=null&&<small>{match?'Mot '+teams[rival(match,team)].name:'Står över'}</small>}
            {incoming?<em>Utmanad</em>:i===next&&<em>{round.result||round.locked?'Låst':'På tur'}</em>}
          </button>
        })}
      </div>
    </header>
    <div className="ls-columns">
      <div className="ls-main">
        <div className="km-line km-split">
          <h3>Omgång {index+1} · {discipline(s,index)}</h3>
          <span className="km-tag">{r.published?'Publicerad':r.locked||r.result?'Inväntar publicering':r.date}</span>
        </div>
        {r.pairs.length>1&&<div className="ls-tabs" role="group" aria-label="Välj duell">
          {r.pairs.map(({ids,accepted,from},i)=><button type="button" key={i} aria-pressed={i===heatIndex} onClick={()=>pick(i)}>
            {ids.map(k=>teams[k].name).join(' – ')}{!r.result&&from!=null&&(accepted?' ✓':' •')}
          </button>)}
        </div>}
        <Duel key={index+'-'+s.revision} {...{data,index,heatIndex,request}}/>
        {bye!==-1&&<p>{teams[bye].name} står över den här omgången.</p>}
        {!r.result&&!r.locked&&<Challenge {...{s,index,pair,coach,demo,mine,send,canPlay}}/>}
        {!coach&&!finished&&<p className="km-hint">{rest?'Vilovecka · Utmaningarna öppnar igen nästa vecka.':
          mine==null?'Du är reserv. Följ lagen och se loppen här.':rounds[next].locked?'Tränaren granskar resultaten.':
          'Välj ett återstående möte i '+discipline(s,next).toLowerCase()+' för att utmana eller svara för ditt lag.'}</p>}
        {!finished&&index!==next&&<button type="button" onClick={()=>open(next)}>Till omgång {next+1} · {shortDate(rounds[next].date)} →</button>}
      </div>
      <aside className="ls-side">
        <Table season={s} {...{mine,finished}}/>
        {finished&&<ClosestFinish {...{s,index,heatIndex,open}}/>}
        {coach&&index===next&&<CoachTools key={next+'-'+r.date} {...{data,next,demo,edit,send,rest}}/>}
      </aside>
    </div>
    {(next>0||finished)&&<HistoryEntry/>}
    <details className="km-guide"><summary>Så fungerar serien</summary>
      <p>Alla möts en gång i fritt och en gång i medley. I medley simmar ni rygg, bröst, fjäril och frisim i den ordningen.</p>
      <p>Vem som helst i laget kan utmana eller tacka ja för laget. Utmaningen ändrar varken datum eller poäng. Alla lopp körs av tränaren även om ett lag inte svarar.</p>
      <p>Viloveckor hoppas över. Vid lika poäng delar lagen placering. Varje lag behåller sina poäng vid spelarbyten.</p>
    </details>
  </>
}
