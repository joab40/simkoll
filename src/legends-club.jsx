import { useViewReady } from './legends-view-timing.js'
import { RaceRewards,legMessage } from './legends-race-rewards.jsx'
import { teamBadges as badges } from './legends-team-badges.js'
import React,{useEffect,useRef,useState} from 'react'
import { apiRequest } from './api-request.js'
import { legendsUrl } from './swim-legends.jsx'
import { favoriteStrokes,strokeName,wearOutfit } from '../shared/legends-player.js'
import { planningAddDays } from '../shared/weekly-planning.js'
import { assign,clubColors,clubEvents,crests,distribute,individualHeat,lineupProblem,maxAttempts,maxTeams,newTeam,placement } from '../shared/legends-club.js'
import { relayTime,strokeForLeg } from './legends-relay.js'
import { stills,queueStill } from './legends-stills.js'
import { requestArtist } from './legends-illustration.jsx'
import { animationArtist } from './legends-graphics/animation/render.js'
import { ClubLeg,FinishBoard,Playback } from './legends-club-race.jsx'
import { practiceClub,practiceRace,playPractice,practiceNews } from './legends-club-demo.js'
import { deferredPanel } from './deferred-panel.jsx'
import './legends-club.css'
import ClubNews from './legends-news.jsx'
import { swimClub } from '../shared/legends-swim-clubs.js'
import { usePublished } from './legends-studio-context.js'
import AquaBoard from './legends-aqua.jsx'
import { RecordList, practiceResults } from './legends-records.jsx'

const Machine=deferredPanel(()=>import('./legends-machine.jsx'),'Öppnar automaten…')
const ClubLounge=deferredPanel(()=>import('./legends-lounge.jsx'),'Öppnar Klubbrummet…')
const ClubHangout=deferredPanel(()=>import('./legends-hangout.jsx'),'Hämtar Simhäng…')
const NorrlandCup=deferredPanel(()=>import('./legends-cup.jsx'),'Öppnar Norrlandscupen…')
const Championships=deferredPanel(()=>import('./legends-km.jsx'),'Hämtar klubbmästerskap…')

export const date=d=>new Date(d+'T12:00Z').toLocaleDateString('sv-SE',{day:'numeric',month:'short',timeZone:'Europe/Stockholm'})
export const practiceId='@demo'
const empty={}
export const weekLabel=['Förra veckan','Denna vecka','Nästa vecka']

// Render a single still per visible member, with the same hands and proportions
// as the studio. Don't retain a full animation rig for every club member.
export function Figure({person}){
  const ref=useRef(null)
  const [failed,setFailed]=useState(false)
  useEffect(()=>{
    const canvas=ref.current
    let release,cancel
    setFailed(false)
    const {model,build,growth}=person
    const key=JSON.stringify(['roster',model,build,growth])
    if(stills.draw(key,canvas))return
    canvas.getContext('2d').clearRect(0,0,canvas.width,canvas.height)
    function paint(){
      release=requestArtist(model,artist=>{
        cancel=queueStill(()=>{
          try{
            if(stills.draw(key,canvas))return
            animationArtist(artist,model)(canvas,{id:'idle',time:.38,build,growth})
            stills.put(key,canvas)
          }catch{setFailed(true)}
          finally{release();release=null}
        })
      },()=>setFailed(true))
    }
    const observer=new IntersectionObserver(entries=>{
      if(!entries.some(entry=>entry.isIntersecting))return
      observer.disconnect()
      paint()
    },{rootMargin:'200px'})
    observer.observe(canvas)
    return ()=>{observer.disconnect();cancel?.();release?.()}
  },[person])
  return <span className="lc-figure">
    <canvas ref={ref} width="272" height="544" aria-hidden="true"/>
    {failed&&<b>{person.nickname[0]}</b>}
  </span>
}

function Slot({person,me,detail,onClick,selected,emptyLabel,leg,displayName,dialog,homeGroup}){
  const Element=onClick?'button':'div'
  return <Element className={'lc-person'+(me?' lc-me':'')} {...(onClick&&{type:'button',onClick,
    'aria-pressed':dialog?undefined:selected,'aria-haspopup':dialog?'dialog':undefined})}>
    {leg!=null&&<span className="lc-number">{leg+1}</span>}
    {person?<Figure person={person}/>:<span className="lc-figure lc-blank">{onClick?'＋':'–'}</span>}
    {selected&&<span className="lc-check" aria-hidden="true">✓</span>}
    <strong>{me?'Du':person?.nickname||emptyLabel}</strong>
    {displayName&&displayName!==person?.nickname&&<small>{displayName}</small>}
    {person&&(person.otherGroup||homeGroup)&&<small>{person.otherGroup||homeGroup}</small>}
    <small>{detail}</small>
  </Element>
}

function TeamStyle({team,update}){
  return <div className="lc-style">
    <label>Lagnamn<input value={team.name} maxLength={22} onChange={e=>update({name:e.target.value})}/></label>
    <div role="group" aria-label="Lagfärg">{clubColors.map((c,i)=>
      <button type="button" key={c} aria-label={['Turkos','Gul','Lila','Grön','Rosa','Orange'][i]} aria-pressed={i===team.color}
        onClick={()=>update({color:i})}><span style={{background:c}}>{team.color===i?'✓':''}</span></button>)}</div>
    <div role="group" aria-label="Lagets märke">{crests.map((c,i)=>
      <button type="button" key={i} aria-label={c} aria-pressed={i===team.crest} onClick={()=>update({crest:i})}>
        <svg viewBox="0 0 32 30" fill="currentColor"><path d={badges[i]}/></svg>
      </button>)}</div>
  </div>
}

function weeklyRoster(people,wide){
  return people.filter(p=>wide?p.friends:!p.otherGroup)
}
function defaultDraft(data,wide=data.board?!!data.board.wide:!!data.betaTogether&&data.people.some(p=>p.otherGroup&&p.together)){
  const pool=weeklyRoster(data.people,wide)
  if(data.board){
    const members=new Set(pool.map(p=>p.id))
    const {event,teams,simulated}=data.board
    return {event,simulated,wide,teams:teams.map(team=>({...team,ids:team.ids.map(id=>members.has(id)?id:null)}))}
  }
  const count=Math.max(1,Math.min(maxTeams,Math.floor(pool.length/4)))
  return {wide,event:'freestyle',teams:distribute(pool,Array.from({length:count},(_,i)=>newTeam(i)),data.week)}
}

export function Lineups({data,draft,edit,coach,profiles,send,busy,practice,km=false,teamLimit=maxTeams,teamMin=1,lockedTeams=false,inspect}){
  const {board,people,me,offset,week}=data
  const editing=Boolean(draft)
  const {teams,event,splits=empty,started=[]}=draft||board||{teams:[]}
  const [preview,setPreview]=useState(false)
  const [selected,select]=useState(null)
  const [styling,style]=useState(null)
  const [swap,substitute]=useState(false)
  const members=new Map(people.map(person=>[person.id,person]))
  const names=new Map(profiles.map(p=>[p.id,p.displayName||p.username]))
  const taken=new Set(teams.flatMap(t=>t.ids))
  const reserves=people.filter(p=>!taken.has(p.id))
  const canSub=coach&&!inspect&&!editing&&offset>=0&&board?.published&&reserves.length>0&&teams.some(t=>t.ids.some(id=>!started.includes(id)))
  const publishError=editing&&lineupProblem(teams,people,true)
  const draftError=editing&&lineupProblem(teams,people,false)
  const mine=me&&placement(teams,me)
  const ordered=teams.map((team,index)=>({team,index}))
  if(mine)ordered.unshift(...ordered.splice(mine.team,1))
  const hint=swap?'Välj en sträcka som inte har startat och en reserv.':
    selected?((members.get(selected.id)?.nickname||'Ledig plats')+' vald · Välj den andra platsen.'):
    'Välj två simmare för att byta plats. Du kan också välja en ledig sträcka.'
  function update(teams){
    edit({...draft,teams})
    select(null)
  }
  function choose(slot){
    if(selected?.team===slot.team&&selected?.leg===slot.leg&&selected?.id===slot.id){select(null);return}
    if(!selected || slot.team==null&&selected.team==null || swap&&slot.team!=null&&selected.team!=null){
      select(slot)
      return
    }
    if(swap){
      const target=slot.team==null?selected:slot
      const reserve=slot.team==null?slot:selected
      if(window.confirm('Sätta in '+members.get(reserve.id).nickname+' på sträcka '+(target.leg+1)+' i '+teams[target.team].name+'?')){
        send({action:'club-substitute',week,revision:board.revision,team:target.team,leg:target.leg,id:reserve.id})
        select(null)
        substitute(false)
      }
    }else update(assign(teams,selected,slot))
  }
  function slot(id,team,leg){
    const person=members.get(id)
    const reserved=team==null
    const interactive=editing || swap&&!started.includes(id)
    const detail=reserved?'Nivå '+person.level:inspect?<>
      {strokeName(strokeForLeg(event,leg))}{splits[id]&&<><br/>{relayTime(splits[id])}</>}
    </>:splits[id]?relayTime(splits[id]):
      (event==='medley'?strokeName(strokeForLeg(event,leg)):'Sträcka '+(leg+1))
    return <Slot key={reserved?id:leg} leg={leg} person={person} detail={detail} me={Boolean(me&&id===me)}
      homeGroup={(draft||board)?.wide?data.group:null}
      emptyLabel={id?'Utgått':'Ledig'} displayName={coach&&names.get(person?.profileId)}
      selected={selected?.team===team&&selected?.leg===leg&&selected?.id===id}
      dialog={Boolean(inspect)} onClick={inspect&&person?()=>inspect(person):interactive?()=>choose({id,team,leg}):null}/>
  }
  function save(action){
    if(action==='club-publish' && draft.simulated && !practice && !window.confirm('Publicera det simulerade resultatet? Veckans lagkapp låses och simmarna kan inte köra egna sträckor.'))return
    send({action,week,revision:board?.revision||0,teams,event,simulated:!!draft.simulated,...(data.canMix&&{wide:!!draft.wide})})
    setPreview(false)
    select(null)
    style(null)
  }
  return <>
    {editing&&<div className="lc-tools">
      <div className="lc-line">
        {!km&&<label>Gren<select value={event} onChange={e=>edit({...draft,event:e.target.value})}>
          {Object.entries(clubEvents).map(([id,label])=><option key={id} value={id}>{label}</option>)}
        </select></label>}
        {!practice&&!km&&<label>Genomförande<select value={draft.simulated?'sim':'play'} onChange={e=>edit({...draft,simulated:e.target.value==='sim'})}>
          <option value="play">Simmarna kör</option><option value="sim">Simulera hela loppet</option>
        </select></label>}
        {!lockedTeams&&<div className="lc-count">
          <button type="button" aria-label="Ta bort sista laget" disabled={teams.length<=teamMin} onClick={()=>{
            if(teams.at(-1).ids.every(id=>!id)||window.confirm('Flytta simmarna i sista laget till reserverna?')){
              style(null);update(teams.slice(0,-1))
            }
          }}>−</button>
          <b>{teams.length} lag</b>
          <button type="button" aria-label="Lägg till ett lag" disabled={teams.length>=teamLimit} onClick={()=>update([...teams,newTeam(teams.length)])}>＋</button>
        </div>}
        {!lockedTeams&&<button type="button" disabled={!people.length} onClick={()=>update(distribute(people,teams,week))}>Fördela efter nivå</button>}
      </div>
      <div className="lc-line">
        <p role="status">{hint}</p>
        {selected?.team!=null&&selected.id&&<button type="button" onClick={()=>update(assign(teams,selected,{id:null}))}>Flytta till reserver</button>}
      </div>
    </div>}
    {!editing&&board&&<div className="lc-line">
      <h3>{clubEvents[event]} · {teams.length} lag</h3>
      {canSub&&<button type="button" onClick={()=>{substitute(!swap);select(null)}}>{swap?'Avbryt byte':'Sätt in reserv'}</button>}
      {swap&&<p role="status">{hint} {selected&&'Vald · '+(members.get(selected.id)?.nickname||'Ledig sträcka')}</p>}
    </div>}
    {Boolean(teams.length)&&<div className="lc-teams">{ordered.map(({team,index})=>{
      const teamStyle=changes=>update(teams.map((t,i)=>i===index?{...t,...changes}:t))
      const count=team.ids.filter(id=>splits[id]).length
      return <section key={index} className="lc-team" style={{'--team':clubColors[team.color]}}>
        <div className="lc-heading">
          <svg viewBox="0 0 32 30" fill="currentColor" aria-hidden="true"><path d={badges[team.crest]}/></svg>
          <h3>{team.name||'Lag '+(index+1)}{mine?.team===index&&<small>Mitt lag</small>}</h3>
          {editing?!lockedTeams&&<button type="button" aria-expanded={styling===index} onClick={()=>style(styling===index?null:index)}>
            {styling===index?'Klar':'Namn & stil'}</button>:<strong>{inspect&&count===4?relayTime(team.ids.reduce((sum,id)=>sum+splits[id],0)):
            inspect&&!board.published?team.ids.filter(id=>members.has(id)).length+' / 4 platser':count+' / 4 i mål'}</strong>}
        </div>
        {editing&&styling===index&&<TeamStyle team={team} update={teamStyle}/>}
        <div className="lc-lineup">{team.ids.map((id,leg)=>slot(id,index,leg))}</div>
      </section>
    })}</div>}
    {reserves.length>0&&<div className={teams.length?'lc-bench lc-reserves':'lc-bench'}>
      <h3>{teams.length?'Reserver':'Simmare i klubbrummet'} · {reserves.length}</h3>
      <div>{reserves.map(p=>slot(p.id))}</div>
    </div>}
    {editing&&!km&&<div className="lc-save">
      <p>{publishError|| (practice?'Testloppet använder exempelspelare och simulerade tider.':
        draft.simulated?'Vid publicering låses resultatet. Simmarna kan se loppet i repris.':
        'Lagen låses vid första starten. Du kan sätta in reserver på sträckor som inte har startat.')}</p>
      <div className="lc-line">
        {!practice&&<button type="button" disabled={busy||!!publishError} aria-expanded={preview&&!publishError} onClick={()=>setPreview(!preview)}>
          {preview?'Dölj simulering':'Provsimma lagen'}</button>}
        {!practice&&!board?.published&&<button type="button" disabled={busy||!!draftError} onClick={()=>save('club-draft')}>Spara utkast</button>}
        <button type="button" className="sc-primary" disabled={busy||!!publishError} onClick={()=>save('club-publish')}>
          {practice?'Prova lagkappen':draft.simulated?'Publicera simulering':board?.published?'Publicera ändringar':'Publicera lagkapp'} →</button>
      </div>
    </div>}
    {editing&&preview&&!publishError&&<FinishBoard key={JSON.stringify(draft)} board={practiceRace(teams,event,people,null,week)} people={members} demo/>}
    {!editing&&board&&!inspect&&<FinishBoard key={week+board.revision} board={board} people={members} past={offset<0} demo={practice}/>}
  </>
}

function MyLeg({data,send,busy}){
  const {board,me,week,offset}=data
  const spot=board&&placement(board.teams,me)
  if(offset<0)return null
  if(board?.simulated)return <div className="lc-note">Tränaren har simulerat veckans lagkapp. Se lagens tider och spela upp loppet nedan.</div>
  if(!spot)return <div className="lc-note">{board?'Du är reserv den här veckan. Tränaren kan sätta in dig på en ledig sträcka.':
    'Ingen lagkapp är publicerad än. Här ser du gruppens simmare så länge.'}</div>
  const {team,leg}=spot
  const completed=board.attempts.filter(Boolean).length
  const pending=board.attempts.includes(null)
  return <>
    {data.raceWeek&&completed<maxAttempts&&<RaceRewards kind="relay" week={data.raceWeek}/>}
    <div className="lc-entry">
    <div>
      <small>{board.teams[team].name} · Sträcka {leg+1}</small>
      <h3>25 m {strokeName(strokeForLeg(board.event,leg)).toLowerCase()}</h3>
      <p>{completed} av {maxAttempts} försök{completed?' · Bäst '+relayTime(board.splits[me]):' · Bästa tiden räknas'}</p>
      {completed>0&&<p>{board.attempts.filter(Boolean).map(relayTime).join(' · ')}</p>}
    </div>
    {completed<maxAttempts?<button type="button" className="sc-primary" disabled={busy} onClick={()=>
      send({action:'club-start',week,team,leg,event:board.event,completed})}>
      {pending?'Fortsätt försöket':completed?'Försök igen':'Kör min sträcka'} →</button>:<b>✓ Alla försök klara</b>}
  </div></>
}

function Meet({data,coach,player,level,getCalendar}){
  const [heats,setHeats]=useState(null)
  const [failed,setFailed]=useState(false)
  const [refresh,reload]=useState(0)
  const [eventId,setEvent]=useState('')
  const [stroke,setStroke]=useState('freestyle')
  const [distance,setDistance]=useState(50)
  const [selected,select]=useState(()=>data.people?.slice(0,4).map(p=>p.id)||[])
  const [lanes,start]=useState(null)
  const stage=useRef(null)
  useEffect(()=>{if(lanes)stage.current?.scrollIntoView({block:'start'})},[lanes])
  const calendar=data.calendar!==false
  useEffect(()=>{
    if(!calendar)return
    let current=true
    setHeats(null);setFailed(false)
    getCalendar().then(list=>{
      if(!Array.isArray(list))throw new Error()
      if(!current)return
      setHeats(list)
      if(!coach)setEvent(list[0]?.id||'')
    }).catch(()=>{if(current)setFailed(true)})
    return ()=>{current=false}
  },[refresh])
  const heat=heats?.find(h=>h.id===eventId)
  const race=heat||{id:data.week+'-'+distance+'-'+stroke,distance,stroke}
  const own=data.people?.find(p=>p.id===data.me)
  const swimmers=coach?data.people.filter(p=>!heat||heat.ids.includes(p.id)):[
    {id:data.me||'me',nickname:player.nickname,model:wearOutfit(player.model,1),level:own?.level||level,build:own?.build,growth:own?.growth}]
  const active=coach?swimmers.filter(p=>selected.includes(p.id)):swimmers
  const label=h=>h.distance+' m '+strokeName(h.stroke).toLowerCase()
  if(lanes)return <div className="lc-score" ref={stage}>
    <div className="lc-line">
      <h3>{heat?heat.title:'Tränarheat'} · {label(race)}</h3>
      <button type="button" onClick={()=>start(null)}>← Till startlistan</button>
    </div>
    <Playback lanes={lanes} individual/>
    <p>Speltider i Swim Legends · Inga resultat skickas till Simkoll.</p>
  </div>
  return <>
    <div className="lc-tools">
      <div className="lc-line">
        <h3>{coach?'Individuell tävling':'Mina starter i Simkoll'}</h3>
        {calendar&&<button type="button" onClick={()=>{setEvent('');reload(refresh+1)}}>Hämta igen ↻</button>}
      </div>
      {calendar&&<p>{coach?'Välj ett eget heat eller en gren från tävlingskalendern. Bara spelare som gått med i Klubbrummet visas.':
        'Här kan din avatar simma dina inskickade och godkända individuella grenar. Bara du ser din simulering.'}</p>}
      {calendar&&failed&&<p role="alert">Tävlingskalendern kunde inte hämtas. Försök igen.</p>}
      {calendar&&!failed&&!heats&&<p role="status">Hämtar grenval…</p>}
      {heats?.length===0&&<p>Inga kommande eller pågående individuella starter hittades.</p>}
      {heats?.length>(coach?0:1)&&<label>Start<select value={eventId} onChange={e=>{
        const id=e.target.value
        setEvent(id)
        if(coach)select(heats.find(h=>h.id===id)?.ids.slice(0,8)||data.people.slice(0,4).map(p=>p.id))
      }}>
        {coach&&<option value="">Eget heat</option>}
        {heats.map(h=><option key={h.id} value={h.id}>{date(h.start)} · {h.title} · {h.number?'#'+h.number+' ':''}{label(h)}</option>)}
      </select></label>}
      {!heat&&coach&&<div className="lc-line">
        <label>Simsätt<select value={stroke} onChange={e=>{
          setStroke(e.target.value)
          if(e.target.value==='medley'&&distance<100)setDistance(100)
        }}>{favoriteStrokes.map(id=><option key={id} value={id}>{strokeName(id)}</option>)}</select></label>
        <label>Distans<select value={distance} onChange={e=>setDistance(Number(e.target.value))}>
          {[25,50,100,200,400].filter(d=>stroke!=='medley'||d>=100).map(d=><option key={d} value={d}>{d} m</option>)}
        </select></label>
      </div>}
    </div>
    {(coach||heat)&&<>
      {coach&&<div className="lc-bench lc-roster">
        <div className="lc-line"><h3>Välj upp till 8 simmare · {active.length} valda</h3>
          <button type="button" onClick={()=>select([])}>Rensa urval</button></div>
        {swimmers.length===0&&<p>Ingen simmare att välja ännu. Be gruppen gå med i Klubbrummet eller prova Övningsläge.</p>}
        <div>{swimmers.map(person=><Slot key={person.id} person={person} detail={'Nivå '+person.level}
          selected={selected.includes(person.id)} onClick={()=>{
            if(selected.includes(person.id))select(selected.filter(id=>id!==person.id))
            else if(selected.length<8)select([...selected,person.id])
          }}/>)}</div>
      </div>}
      <div className="lc-entry lc-heat">
        {!coach&&<Figure person={swimmers[0]}/>}
        <div><small>{heat?<>{heat.title}<br/>{date(heat.start)}{heat.start!==heat.end&&' – '+date(heat.end)}{heat.number&&' · #'+heat.number}</>:'Eget heat'}</small>
          <h3>{label(race)}</h3>
          <p>Simulerat lopp i 25 m-bassäng. Tider och anmälningar i Simkoll påverkas inte.</p>
        </div>
        <button type="button" className="sc-primary" disabled={!active.length}
          onClick={()=>start(individualHeat(active,race))}>{coach?'Starta simulering':'Simma med '+player.nickname} →</button>
      </div>
    </>}
  </>
}

function ClubInvite({player,progress,showGrowth,groupId,send,busy,back}){
  const person={nickname:player.nickname,model:wearOutfit(player.model,2),
    ...(showGrowth!==false&&{build:progress?.build,growth:progress?.growth})}
  return <section className="lc-entry lc-join">
    <div>
      <h3>Vill du gå med i Klubbrummet?</h3>
      <p>Simma lagkapp och tävla i KM med din grupp.</p>
    </div>
    <Figure person={person}/>
    <div className="lc-invite-info">
      <p>Gruppen ser din avatar, ditt smeknamn, din nivå, dina tävlingstider och dina AQUA-poäng i spelet. Tränarna ser också din spelstatistik.</p>
      <details>
        <summary>Mer om synlighet</summary>
        <p>Din avatar kan promenera på gruppens karta även när du är offline. Du väljer själv om du vill visa att du är på kartan.</p>
        <p>Tränarna ser dina tävlings-PB, XP, Gainz, mynt, energi och egenskaper. De kan ge mynt och energi eller justera egenskaper. Tränare med tillgång till kalendern kan provsimma dina grenval.</p>
        <p>I Klubb News kan gruppen se dina tävlingsresultat. I KM och Lagkappsserien visas din tävlingsstil. Andra grupper ser normalt KM-tider och spelrekord utan ditt namn. Om du lämnar döljs ditt namn och din avatar. Tiderna finns kvar.</p>
        <p>Din träningsdagbok är privat. Du kan lämna när du vill. Kompisdueller och extra delning med tränarna väljer du själv under Min synlighet i klubben.</p>
      </details>
    </div>
    <div className="lc-invite-actions">
      <button type="button" className="sc-primary" disabled={busy} onClick={()=>send({action:'club-join',groupId})}>Ja, gå med</button>
      <button type="button" disabled={busy} onClick={back}>Nej tack</button>
    </div>
  </section>
}

function ClubWeek({trainCup,homeLabel='Simhallen',coach,openTour,demoDay,showAgenda,progress,openBook,openDuel,duelCount,showSharing,onSharing,practice,player,level,initialTab,save,showGrowth,guard,code,group,profiles,offset,onRevoked,back,changeWeek,changeGroup}){
  const [tab,setTab]=useState(initialTab||'relay')
  const [records,setRecords]=useState(null)
  const [news,setNews]=useState(null)
  const [kmId,setKmId]=useState(null)
  const tour=usePublished('tour')?.value
  const [sharing,setSharing]=useState({live:false,testPb:false,practice:false,duels:false})
  function visibility(){
    return <div className="lc-sharing">
      {Object.hasOwn(sharing,'friends')&&<div className="lc-across">
        <label><input type="checkbox" checked={sharing.friends} onChange={e=>setSharing({...sharing,friends:e.target.checked,friendDuels:e.target.checked&&sharing.friendDuels})}/>Visa min avatar för andra träningsgrupper</label>
        <small>Ni som väljer detta ser varandras avatar, smeknamn, grupp och nivå. Det öppnar för övningslag, tävlingslag och Simhäng över gruppgränserna. AI-samtal styrs separat. Era namn syns vid gemensamma tävlingsresultat.</small>
        {sharing.friends&&<>
          <label><input type="checkbox" checked={sharing.friendDuels} onChange={e=>setSharing({...sharing,friendDuels:e.target.checked})}/>Dela mina spel-PB med kompisar i andra grupper</label>
          <small>De kan simma mot din sparade tid och se start och mellantider. Dina riktiga simtider och din dagbok förblir privata.</small>
        </>}
      </div>}
      <label><input type="checkbox" checked={!!sharing.duels} onChange={e=>setSharing({...sharing,duels:e.target.checked})}/>Låt simmarkompisar i gruppen utmana mina PB i spelet</label>
      <small>Ni kan skicka utmaningar inom gruppen. Kompisar kan möta din avatar offline och se ditt spel-PB med start och mellantider. När du simmar klart en utmaning ser ni båda sluttiden. Stänger du av delningen tas utmaningarna bort för er båda.</small>
      <label><input type="checkbox" checked={sharing.live} onChange={e=>setSharing({...sharing,live:e.target.checked})}/>Visa vilken spelvy jag har öppen för tränarna</label>
      <label><input type="checkbox" checked={sharing.testPb} onChange={e=>setSharing({...sharing,testPb:e.target.checked})}/>Visa även mina bästa testtider för tränarna</label>
      <label><input type="checkbox" checked={!!sharing.practice} onChange={e=>setSharing({...sharing,practice:e.target.checked})}/>Dela mina träningsresultat och kurvor i spelet med tränarna</label>
      <small>Tränare med tillgång till Swim Legends kan då se dina sparade försök, träningsbästan och veckostatistik. Du kan stänga av delningen här när du vill.</small>
    </div>
  }
  const [data,setData]=useState(null)
  const [draft,setDraft]=useState(null)
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState('')
  const [note,setNote]=useState('')
  const [dirty,setDirty]=useState(false)
  const alive=useRef(false)
  const lock=useRef(false)
  const top=useRef(null)
  const url=legendsUrl+'&club='+encodeURIComponent(group)+'&offset='+offset
  const board=data?.board
  const spot=board&&data.me&&placement(board.teams,data.me)
  const locked=board?.locked??Boolean(board?.started.length)
  function load(){send({action:'club-open',sync:true})}
  const relay=tab==='relay'
  const showingRecords=tab==='records'||tab==='aqua'
  function refresh(){
    if(tab==='machine'&&data)return setData({...data,machineKey:(data.machineKey||0)+1})
    if(!data)return load()
    if(tab==='news'||showingRecords)return send({action:tab==='news'?'club-news':'club-records'})
    load()
  }
  async function getCalendar(){
    if(practice)return [{id:'demo',number:1,title:'Simkoll Cup',start:data.week,end:planningAddDays(data.week,6),
      distance:100,stroke:'medley',ids:coach?data.people.slice(0,4).map(p=>p.id):['me']}]
    const result=coach?await apiRequest(url,code,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'club-calendar'})}):
      await save({action:'club-calendar',gameId:player.gameId})
    return result.heats
  }
  useEffect(()=>{
    alive.current=true
    load()
    return ()=>{alive.current=false}
  },[])
  useEffect(()=>{
    if(!guard||tab==='km'||tab==='series'||tab==='cup')return
    guard.current=()=>!lock.current && (!dirty||window.confirm('Lämna dina osparade lagändringar?'))
    return ()=>{guard.current=null}
  },[guard,dirty,tab])
  async function send(body){
    if(lock.current)return
    lock.current=true
    setBusy(true);setError('');setNote('')
    const action=body.action
    try{
      let next
      if(action==='club-records'||action==='club-news'){
        const isNews=action==='club-news'
        if(practice)next=isNews?practiceNews(data,demoDay,tour):practiceResults(data.people,data.me)
        else if(coach)next=await apiRequest(url,code,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)})
        else next=await save({...body,gameId:player.gameId})
        if(alive.current){
          if(isNews)setNews(next)
          else setRecords(next)
        }
        return
      }
      if(practice){
        if(action==='club-open')next=practice&&data?{...data,round:null}:practiceClub(player,progress)
        else if(coach)next={...data,board:practiceRace(body.teams,body.event,data.people,null,data.week)}
        else next=playPractice(data,action,body.taps)
      }else if(coach){
        next=await apiRequest(url,code,action==='club-open'?{}:{
          method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...body,offset}),
        })
      }else next=await save({...body,gameId:player.gameId,offset,showGrowth})
      if(!alive.current)return
      if(!next?.week)throw new Error('Klubbrummet kunde inte hämtas.')
      setData(next)
      if(!coach&&!practice){
        onSharing?.(!!next.me,!!next.sharing?.live)
        if(next.sharing)setSharing(next.sharing)
        else if(!next.me)setSharing({live:false,testPb:false,practice:false,duels:false})
        if(action==='club-join'&&next.me&&['news','cup'].includes(initialTab))setTab(initialTab)
        if(action==='club-visibility')setNote('Din synlighet är sparad.')
      }
      if(!coach&&!next.me){
        setNews(null);setRecords(null)
        if(tab!=='heat')setTab('relay')
      }
      const editing=coach && offset>=0 && (!next.board?.published || practice&&action==='club-open')
      setDraft(editing?defaultDraft(next):null)
      setDirty(false)
      if(action==='club-finish')setNote('I mål på '+relayTime(next.board.attempts.at(-1))+'! '+(next.award?legMessage(next.award)+' · ':'')+'Din bästa tid räknas för laget.')
      if(action==='club-publish'&&!practice)setNote('Lagkappen är publicerad för '+next.group+'.')
      if(action==='club-draft')setNote('Utkast sparat. Bara tränare kan se det.')
      if(action==='club-substitute')setNote('Reserven har tagit plats i laget.')
      if(action!=='club-open')top.current?.scrollIntoView({block:'start'})
    }catch(e){
      if(!alive.current)return
      if(e.status===403||e.status===401){
        setData(null);setDraft(null)
        onRevoked?.()
      }
      setError(e.message||'Försök igen.')
    }finally{
      lock.current=false
      if(alive.current)setBusy(false)
    }
  }
  function allowChange(){
    return !busy&&(guard?.current?.()??true)
  }
  function chooseTab(next){
    if(!['km','series'].includes(tab)||next===tab||allowChange()){
      if(next==='cup'&&tab!==next)timing?.navigate('cup')
      setTab(next)
      if(next==='cup'||tab==='cup')top.current?.scrollIntoView({block:'start'})
    }
  }
  const round=data?.round
  const joined=data&&(data.me||coach)
  const timing=useViewReady('club',!!data && (tab!=='news'||!joined||!!news))
  useEffect(()=>{
    if(tab==='news'&&joined&&!round)send({action:'club-news'})
  },[tab,joined,round])
  function openEvent({kind,id}){
    if(!allowChange())return
    if(kind==='tour')return openTour(id)
    if(kind==='km'){setKmId(id);setTab('km')}
    if(kind==='relay'){
      if(offset!==0)return changeWeek(0)
      setTab('relay')
      if(!practice&&!coach)load()
    }
    top.current?.scrollIntoView({block:'start'})
  }
  const sharingPanel=useRef(null)
  const wide=Boolean((draft||board)?.wide)
  const lineup=coach&&data?.people?weeklyRoster(data.people,wide):data?.people
  const clubRoster=data?.sharing?.friends||coach&&data?.people?.some(p=>p.otherGroup)
  const betaRoster=data?.betaAcross&&!clubRoster&&(tab==='roster'||data.betaTogether)
  const wholeClub=clubRoster&&(!coach||tab==='roster'||tab==='heat')
  // Only follow the visibility shortcut for existing members. A new member
  // goes straight to the room, even when arriving via a duel invitation.
  const sharingShortcut=useRef(showSharing)
  useEffect(()=>{
    if(!data||!sharingShortcut.current||!relay)return
    sharingShortcut.current=false
    if(sharingPanel.current){
      sharingPanel.current.open=true
      sharingPanel.current.scrollIntoView({block:'center'})
    }
  },[data,relay])
  if(tab==='cup'&&!coach&&!round&&(joined||!data&&!error))return <div ref={top} className="lc-body">
    <div className="lc-line lc-nav">
      <button type="button" onClick={()=>allowChange()&&back()}>← {homeLabel}</button>
      <button type="button" disabled={!joined} onClick={()=>allowChange()&&chooseTab('news')}>Klubbrummet</button>
      <b>SWIM <em>LEGENDS</em></b>
    </div>
    {practice&&<div className="lc-note">Övningsläge · Exempellag. Inget sparas.</div>}
    {joined?<NorrlandCup trainCup={trainCup} key={player.gameId} save={save} player={player} demo={practice?data:null} portraits={data.people} guard={guard}/>:
      <p role="status">Hämtar dina lag…</p>}
  </div>
  return <div ref={top} className="lc-body">
    <div className="lc-line lc-nav">
      {!coach&&<button type="button" disabled={busy} onClick={()=>allowChange()&&back()}>← {homeLabel}</button>}
      {coach&&changeGroup(allowChange)}
      {joined&&!practice&&!round&&tab!=='heat'&&tab!=='km'&&tab!=='series'&&tab!=='cup'&&<button type="button" disabled={busy} onClick={()=>allowChange()&&refresh()}>Uppdatera ↻</button>}
      {joined&&!coach&&!practice&&!round&&<button type="button" disabled={busy} aria-pressed={tab==='machine'}
        onClick={()=>chooseTab('machine')}><span aria-hidden="true">🥪</span> Automaten</button>}
      <b>SWIM <em>LEGENDS</em></b>
    </div>
    {practice&&<div className="lc-note">Övningsläge · Exempelspelare och speltider. Inget sparas.</div>}
    <div className="lc-line lc-title">
      <div><small>{data?(betaRoster?'Din grupp och betagruppen':wholeClub?'Klubben':coach&&wide?'Klubblag · '+data.group:data.group)+(joined?' · '+(wholeClub?data.people.length:lineup.length)+' simmare':''):'Swim Legends'}</small>
        <h2>{coach?'Lagbyggaren':'Klubbrummet'}</h2></div>
      {joined&&!practice&&!round&&relay&&<div className="lc-toggle" role="group" aria-label="Välj tävlingsvecka">
        {weekLabel.slice(0,coach?3:2).map((text,index)=><button type="button" key={text} aria-pressed={offset===index-1}
          onClick={()=>index-1!==offset&&allowChange()&&changeWeek(index-1)}>{text}</button>)}
      </div>}
    </div>
    {!round&&error&&<div className="lc-line"><p role="alert">{error}</p>
      <button type="button" disabled={busy} onClick={()=>allowChange()&&refresh()}>Hämta igen</button></div>}
    {note&&(relay||tab==='roster')&&<p className="lc-success" role="status">{note}</p>}
    {busy&&!round&&<p role="status">{data?'Uppdaterar…':'Hämtar klubbrummet…'}</p>}
    {data&&relay&&!joined&&<ClubInvite player={player} progress={progress} showGrowth={showGrowth} groupId={data.groupId}
      send={send} busy={busy} back={()=>allowChange()&&back()}/>}
    {joined&&!coach&&!practice&&!round&&data.canHangout&&<ClubHangout player={player} save={save} onRevoked={onRevoked}/>}
    {data&&!round&&<div className="lc-toggle lc-tabs" role="group" aria-label="Välj aktivitet">
      {joined&&<button type="button" disabled={busy} aria-pressed={tab==='news'} onClick={()=>chooseTab('news')}>Klubb News</button>}
      {(joined||!relay)&&<button type="button" disabled={busy} aria-pressed={relay} onClick={()=>chooseTab('relay')}>{joined?'Veckans lagkapp':'Klubbrummet'}</button>}
      {joined&&!coach&&<button type="button" disabled={busy} aria-pressed={tab==='series'} onClick={()=>chooseTab('series')}>Lagkappsserien</button>}
      {joined&&!coach&&<button type="button" disabled={busy} aria-pressed={tab==='cup'} onClick={()=>chooseTab('cup')}>Mina lag · Cupen</button>}
      <button type="button" disabled={busy} aria-pressed={tab==='heat'} onClick={()=>chooseTab('heat')}>{coach?'Simulera tävling':'Mina starter'}</button>
      {joined&&!coach&&<button type="button" disabled={busy} aria-pressed={tab==='km'} onClick={()=>{setKmId(null);chooseTab('km')}}>KM</button>}
      {joined&&!coach&&openDuel&&<button type="button" disabled={busy} onClick={()=>allowChange()&&openDuel()}>Utmaningar {!!duelCount&&<b className="dc-badge">{duelCount}</b>}</button>}
      {openBook&&<button type="button" disabled={busy} onClick={()=>allowChange()&&openBook()}>Rekordboken</button>}
      {joined&&[['records','Spelrekord'],['aqua','AQUA-toppen']].map(([key,title])=>
        <button key={key} type="button" disabled={busy} aria-pressed={tab===key} onClick={()=>{
          if(tab!==key&&!allowChange())return
          setTab(key)
          if(!showingRecords||!records){setRecords(null);send({action:'club-records'})}
        }}>{title}</button>)}
      {joined&&<button type="button" disabled={busy} aria-pressed={tab==='roster'} onClick={()=>chooseTab('roster')}>Alla simmare</button>}
    </div>}
    {joined&&tab==='news'&&!round&&news&&<ClubNews news={news} people={data.people} me={data.me} showAgenda={showAgenda}
      openEvent={!coach?openEvent:null} openTour={!!openTour} busy={busy}/>}
    {joined&&tab==='records'&&!round&&records&&<RecordList records={records.records} classRecords={records.classRecords} recordsFrom={records.recordsFrom} practice={practice}/>}
    {joined&&tab==='aqua'&&!round&&records&&<AquaBoard people={practice?records.people:records.aquaSwimmers||[]} recordsFrom={records.recordsFrom} practice={practice}/>}
    {joined&&tab==='km'&&!round&&!coach&&<Championships initialId={kmId} save={save} player={player} demoOnly={practice} guard={guard}/>}
    {joined&&tab==='series'&&!round&&!coach&&<Championships seriesOnly save={save} player={player} demoOnly={practice} guard={guard}/>}
    {data&&tab==='heat'&&!round&&<Meet key={data.week} data={data} coach={coach} player={player} level={level} getCalendar={getCalendar}/>}
    {joined&&tab==='machine'&&!round&&!coach&&!practice&&
      <Machine key={data.me+'-'+data.week+'-'+data.machineKey} player={player} save={save}
        setBusy={value=>{lock.current=value;setBusy(value)}}
        person={data.people.find(p=>p.id===data.me)}/>}
    {joined&&!round&&!coach&&!practice&&(relay||tab==='roster')&&<details className="lc-privacy" ref={sharingPanel}>
      <summary>Min synlighet i klubben{data.sharing?.friends!==undefined&&<small> · {data.sharing.friends?'Även andra grupper':data.betaAcross?'Min grupp och betagruppen':'Bara min grupp'}</small>}</summary>
      {data.betaTogether?<p>Ni spelar tillsammans i betagruppen. Ni kan vinka, spela Simhäng, utmana varandras spel-PB och tävla ihop. Dina val nedan gäller utanför betagruppen.</p>:data.betaAcross&&<p>Tränaren har öppnat betagruppen. Ni ser varandras avatar, smeknamn, nivå och grupp och kan simma övningslagkapp direkt. Valet nedan gäller även utanför betagruppen.</p>}
      {visibility()}
      <button type="button" className="sc-primary" disabled={busy} onClick={()=>send({action:'club-visibility',...sharing})}>Spara synlighet</button>
      <details><summary>Mer om synlighet och att lämna Klubbrummet</summary>
      <p>Tränare med tillgång till Swim Legends kan se XP, Gainz, mynt, energi och egenskaper på ditt spelarkort. De kan ge spelmynt och energi eller justera egenskaper. Bara du ändrar utseendet.</p>
      <p>Gruppen ser din klubbstil, ditt smeknamn, din nivå och dina speltider. I KM och Lagkappsserien visas din tävlingsstil. Om du lämnar döljs avataren och namnet. Redan simmade tider finns kvar i resultaten.</p>
      <p>Individuella lopp i KM och Sverigetouren kan ge spelrekord. Tränarna ser dina tävlings-PB. Testlopp ger inga spelrekord.</p>
      <button type="button" disabled={busy} onClick={()=>window.confirm('Lämna Klubbrummet? Din avatar finns kvar i spelet.')&&send({action:'club-leave'})}>Lämna Klubbrummet</button>
      </details>
    </details>}
    {joined&&tab==='roster'&&!round&&!coach&&!practice&&(data.people.length>1||data.roomAI)&&
      <ClubLounge key={[data.me,data.roomAI?.config].join('/')} data={data} player={player} save={save}
        onFavorites={favorites=>setData(prev=>prev?.me===data.me&&prev.roomAI?.config===favorites.config
          ?{...prev,roomAI:{...prev.roomAI,favorites}}:prev)}
        onPermission={offline=>setData(prev=>prev?.me===data.me&&prev.roomAI?.config===data.roomAI.config
          ?{...prev,roomAI:{...prev.roomAI,offline,...((offline.paused||offline.until===0)&&{favorites:undefined})}}:prev)}/>}
    {joined&&tab==='roster'&&!round&&<div className="lc-bench lc-roster">
      <h3>{betaRoster?'Din grupp och betagruppen':clubRoster?'Hela klubben':data.group} · {data.people.length} simmare</h3>
      {!coach&&!practice&&<p>Här ser du din grupp även när kompisarna är offline. {data.betaAcross?'Du ser också de andra som tränaren har valt för betatestet.':data.sharing?.friends?'Du ser också spelare från andra grupper som valt att synas.':data.sharing?.friends===false&&'För att se varandra över gruppgränserna behöver ni båda välja att synas under Min synlighet i klubben.'}</p>}
      <div>{data.people.map(person=><Slot key={person.id} person={person} homeGroup={clubRoster||betaRoster?data.group:null} detail={swimClub(person.model.swimClub).short+' · Nivå '+person.level}
        displayName={coach?profiles.find(p=>p.id===person.profileId)?.displayName:person.id===data.me?'Du':''}/>)}</div>
    </div>}
    {joined&&relay&&!round&&<>
      <div className="lc-line">
        <div><h3>{offset<0?'Förra veckans lagkapp':offset>0?'Nästa veckas lagkapp':'Veckans lagkapp'}</h3>
          <p>{date(data.week)} – {date(planningAddDays(data.week,6))}{offset<0?' · Avslutad':' · Till söndag 23.59, svensk tid'}</p>
        </div>
        {coach&&board&&<div className="lc-line">
          <b>{practice?'Tränartest':!board.published?'Utkast':board.simulated?'Simulerad':locked?'Startad':'Publicerad'}</b>
          {!draft&&offset>=0&&(!locked||practice)&&<button type="button" onClick={()=>setDraft(defaultDraft(data))}>Ändra lagen</button>}
          {draft&&board.published&&!practice&&<button type="button" onClick={()=>{setDraft(null);setDirty(false)}}>Avbryt</button>}
        </div>}
      </div>
      {coach&&data.canMix&&draft&&<div className="lc-sharing lc-across">
        <label><input type="checkbox" checked={wide} disabled={busy} onChange={e=>{
          if(dirty&&!window.confirm('Byt urval och fördela simmarna i nya lag?'))return
          setDraft({...defaultDraft({...data,board:null},e.target.checked),event:draft.event,simulated:draft.simulated})
          setDirty(true)
        }}/>Blanda träningsgrupper</label>
        <small>{wide?lineup.length+' spelare tillgängliga för blandade lag. '+data.group+' är värd. Varje simmare kan delta i en publicerad veckolagkapp.':'Ta med spelare från betagruppen och klubbkompisar som delar sin avatar med andra träningsgrupper.'}</small>
      </div>}
      {!draft&&board?.wide&&<p className="lc-note">Klubblag · {data.host} är värd för veckans lagkapp.</p>}
      {coach&&!lineup.length&&!wide&&<p className="lc-note">Inga spelare har gått med ännu. Be simmarna öppna Klubbrummet i simhallen och välja ”Ja, gå med”.</p>}
      {offset<0&&!board&&<p>Ingen lagkapp förra veckan.</p>}
      {!coach&&<MyLeg data={data} send={send} busy={busy}/>}
      {(offset>=0||board)&&<fieldset disabled={busy} className="lc-field">
        <Lineups key={data.week+'-'+wide+'-'+lineup.map(p=>p.id).join()+'-'+(board?.revision||0)+'-'+Boolean(draft)} data={{...data,people:lineup}} profiles={profiles}
          coach={coach} draft={draft} edit={next=>{setDraft(next);setDirty(true);setNote('')}} busy={busy} practice={practice} send={send}/>
      </fieldset>}
    </>}
    {round&&spot&&<>
      <ClubLeg round={round} event={board.event} leg={spot.leg} busy={busy} error={error}
        person={data.people.find(p=>p.id===data.me)} attempt={board.attempts.filter(Boolean).length+1}
        finish={taps=>send({action:'club-finish',week:data.week,...spot,event:board.event,token:round.token,taps})}/>
      {!busy&&<button type="button" onClick={load}>Tillbaka till laget</button>}
    </>}
  </div>
}

export default function ClubRoom({coach=false,groups=[],profiles=[],initialGroup='',initialOffset=0,...props}){
  const [chosen,setGroup]=useState(initialGroup)
  const [offset,setOffset]=useState(initialOffset)
  const [entry,setEntry]=useState(props.initialTab)
  function changeWeek(week){
    setEntry('relay')
    setOffset(week)
  }
  const group=chosen===practiceId||groups.some(([id])=>id===chosen)?chosen:groups[0]?.[0]||''
  const practice=coach?group===practiceId:!props.save
  function changeGroup(allow){
    return <label>Grupp<select value={group} onChange={e=>{
      if(allow()){setGroup(e.target.value);setOffset(0)}
    }}>
      {!groups.length&&<option value="">Inget betaurval</option>}
      {groups.map(([id,label])=><option key={id} value={id}>{label}</option>)}
      <option value={practiceId}>Övningsläge</option>
    </select></label>
  }
  return <div className={coach?'sc-game lc-club':'lc-club'}>
    {coach&&!group?<div className="lc-body">
      <h2>Lagbyggaren</h2><p>Välj en testgrupp eller enskilda betaspelare under Inställningar. Simmarna går sedan med i Klubbrummet i spelet.</p>
      <button type="button" className="sc-primary" onClick={()=>setGroup(practiceId)}>Prova med exempellag →</button>
    </div>:<ClubWeek {...props} initialTab={entry} key={group+'-'+offset} coach={coach} group={group} practice={practice}
      offset={offset} changeWeek={changeWeek} profiles={profiles} changeGroup={changeGroup}/>}
  </div>
}
