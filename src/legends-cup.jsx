import React,{useEffect,useRef,useState} from 'react'
import { cupClasses,cupEvents,cupPath,ghosts,sources } from '../shared/legends-norrland.js'
import { rosterProblem,slot,startingFour,suggestedFour,cupStandings,exchanges } from '../shared/legends-cup.js'
import { clubColors,crests } from '../shared/legends-club.js'
import { teamBadges } from './legends-team-badges.js'
import { playerCategory,strokeName } from '../shared/legends-player.js'
import { strokeForLeg } from '../shared/legends-splits.js'
import { kmTime } from '../shared/legends-km-engine.js'
import { Badge } from './legends-swim-clubs.jsx'
import { ArenaReplay } from './legends-km-results.jsx'
import { Cup } from './legends-km.jsx'
import { practiceCup } from './legends-cup-demo.js'
import './legends-cup.css'

const shields={
  lulea:['LS','11477f','ffdd64'],skelleftea:['SSK','171e31','fbc13a'],burea:['BSS','12347f','7dedff'],
  harnosand:['HSS','971941','ffd387'],dorotea:['DIF','194930','8bf7b1'],iksu:['IKSU','491967','ffb1ff'],
  pitea:['PS','ab193d','fff1cc'],solleftea:['SAS','142b67','fb9e46'],boden:['BSF','056357','8afce4'],
  hoga:['HK','32207c','9cc8ff'],
}
function Crest({club,team}){
  if(club?.avatar)return <Shield team={club}/>
  if(club)return <Badge id={club.id}>{shields[club.id]&&<Shield club={club}/>}</Badge>
  return <Shield team={team}/>
}
function Shield({club,team}){
  const [text,ink,accent]=club?shields[club.id]:['','062442',clubColors[team.color].slice(1)]
  return <svg viewBox="0 0 48 52" aria-hidden="true">
    <path d="M24 2L45 9L43 31Q39 43 24 50Q9 43 5 31L3 9Z" stroke={'#'+accent} strokeWidth="2.5" fill={'#'+ink}/>
    {club?<><path fill={'#'+accent} d="M9 17L17 9L21 13L27 7L38 17ZM10 34Q16 30 24 34T38 33Q34 42 23 38T10 34"/>
      <text x="24" y="30" textAnchor="middle" fill="white" fontSize={text.length===4?11:13} fontWeight="900">{text}</text></>:
      <path d={teamBadges[team.crest]} fill={'#'+accent} transform="translate(8 10)"/>}
  </svg>
}

function Choices({items,value,change,label}){
  return <div className="lc-toggle" role="group" aria-label={label}>{Object.entries(items).map(([k,v])=>
    <button type="button" key={k} aria-pressed={k===value} onClick={()=>change(k)}>{v}</button>)}</div>
}

function Builder({data,team,category,send,cancel}){
  const {me,people}=data
  const proposed=!team&&suggestedFour(me,people,category)
  const [members,set]=useState(team?team.members.filter(Boolean):[me])
  const [name,rename]=useState(team?.name||'')
  const [color,tint]=useState(team?.color||0)
  const [crest,mark]=useState(team?.crest||0)
  const problem=rosterProblem(category,members,people)
  const familiar=proposed?.slice(1).map(id=>people.find(p=>p.id===id)).filter(p=>p.talks)
  return <div className="nc-panel">
    <div className="lc-line"><h3>{team?'Ändra lag':'Bygg ditt lag'} · {cupClasses[category]}</h3>
      {cancel&&<button type="button" onClick={cancel}>Avbryt</button>}</div>
    {familiar?.length>0&&<div className="lc-line km-hint">
      <span>Jag har snackat med {familiar.map(p=>p.nickname).join(' och ')} i Klubbrummet. Ska vi bilda lag?</span>
      <button type="button" onClick={()=>set(proposed)}>Välj föreslagen fyra</button></div>}
    <div className="nc-kit"><Crest team={{color,crest}}/>
      <label>Lagnamn<input maxLength={22} placeholder="T.ex. Norrsken" value={name} onChange={e=>rename(e.target.value)}/></label>
      <label>Märke<select value={crest} onChange={e=>mark(Number(e.target.value))}>
        {crests.map((c,i)=><option value={i} key={c}>{c}</option>)}</select></label>
      <div className="nc-colors">{clubColors.map((c,i)=><button type="button" key={c} aria-pressed={color===i}
        aria-label={['Turkos','Gul','Lila','Grön','Rosa','Orange'][i]} onClick={()=>tint(i)} style={{background:c}}>{color===i?'✓':''}</button>)}</div>
    </div>
    <strong>Trupp · {members.length} av 8</strong>
    <p>Välj minst fyra. Varje simmare kan vara med i ett tjej- eller killag och ett mixedlag, även som reserv. Alla i laget kan starta lopp. Synliga lag i samma klass kan se ert lagnamn, märke och lag-PB och utmana tiden.</p>
    <div className="nc-roster">{people.filter(p=>p.id===me||category==='Mixed'||playerCategory(p.model)===category||members.includes(p.id)).map(p=>{
      const selected=members.includes(p.id)
      const taken=p[slot(category)]&&!team?.members.includes(p.id)
      return <button type="button" key={p.id} disabled={p.id===me||taken||(!selected&&members.length>=8)} aria-pressed={selected}
        onClick={()=>set(selected?members.filter(id=>id!==p.id):[...members,p.id])}>
        {selected?'✓ ':''}{p.nickname} · {playerCategory(p.model)==='Dam'?'Tjej':'Kille'}
        <small>{taken?'Har redan lag':p.id===me?'Du · Kapten':p.talks?p.talks+' samtal i Klubbrummet':selected?'I truppen':'Välj'}</small>
      </button>
    })}</div>
    {problem&&<p>{problem}</p>}
    {team&&<p>Tar du bort en simmare försvinner repriser där simmaren deltog. Lagets rekord och medaljer finns kvar.</p>}
    <button type="button" className="sc-primary" disabled={!!problem||!name.trim()}
      onClick={()=>send(team?'edit':'create',{category,name,color,crest,members})}>{team?'Spara truppen':'Skapa lag'}</button>
  </div>
}

const seconds=t=>(t/100).toFixed(2).replace('.',',')+' s'
const gap=diff=>diff===0?'Lika tid':(Math.abs(diff)/100).toFixed(2).replace('.',',')+' s '+(diff>0?'efter':'före')
function Result({replay,me,close,position}){
  const {meet}=replay
  const heat=meet.heats[0],event=meet.events[0],people=new Map(replay.people.map(p=>[p.id,p]))
  const [a,b]=heat.entries
  const sum=(entry,start,end)=>entry.times.slice(start,end).reduce((x,y)=>x+y,0)
  const differences=event.teams[0].ids.map((_,i)=>sum(a,i*4,i*4+4)-sum(b,i*4,i*4+4))
  const lost=Math.max(...differences),leg=differences.indexOf(lost)
  return <div className="nc-panel">
    <div className="lc-line"><h3>{a.total<b.total?'Seger!':a.total===b.total?'Oavgjort':'I mål'} · {kmTime(a.total)}</h3>
      <button type="button" onClick={close}>Stäng resultat</button></div>
    <div className="nc-kit"><Crest team={event.teams[0]}/><strong>{event.teams[0].name}</strong>
      <span>mot</span><Crest club={replay.ghost}/><strong>{replay.ghost.name}</strong></div>
    <p>4 × 100 m {cupEvents[event.stroke].toLowerCase()} · {gap(a.total-b.total)}
      {replay.medal&&' · 🏅 '+replay.medal}{replay.best&&' · Nytt lag-PB'}</p>
    {position&&<strong role="status">{position}</strong>}
    {replay.spirit&&<div className="nc-feeling">
      <b>Lagkänsla · {replay.spirit.chance} % chans till lyft</b>
      {replay.spirit.gain?<p>{people.get(event.teams[0].ids[replay.spirit.leg]).nickname} fick extra fart på sträcka {replay.spirit.leg+1}! Laget vann {seconds(replay.spirit.gain)}.</p>:
        <p>Inget lyft i det här loppet. Samtal i Klubbrummet mellan de fyra som startar kan höja chansen till 20 %.</p>}
    </div>}
    <ArenaReplay key={meet.id} {...{meet,event,heat,people,me}}/>
    <div className="nc-splits"><b>Sträcka</b><b>Vårt lag</b><b>Spöklag</b><b>Totalt</b>
      {event.teams[0].ids.map((id,i)=><React.Fragment key={id}>
        <span>{people.get(id).nickname}<small>{strokeName(strokeForLeg(event.stroke,i))} · {i?'Växling':'Start'} {(a.reactions[i]/100).toFixed(2).replace('.',',')} s</small></span>
        <span>{kmTime(sum(a,i*4,i*4+4))}</span><span>{kmTime(sum(b,i*4,i*4+4))}</span>
        <span>{gap(sum(a,0,i*4+4)-sum(b,0,i*4+4))}</span></React.Fragment>)}
    </div>
    {lost>0&&<p className="km-hint">Störst tapp på sträcka {leg+1} ({strokeName(strokeForLeg(event.stroke,leg)).toLowerCase()}). Där var ni {gap(lost)} spöklaget. Prova en annan startordning och simma igen.</p>}
    <p>Spöklagets sluttid är {kmTime(b.total)} ({sources[replay.ghost.source]||'Lag-PB'}). Avatarer, växlingar och sträcktider är simulerade.</p>
  </div>
}

function Race({team,data,stroke,send,edit,demo,mode,choose}){
  const {people,me}=data
  const [ids,set]=useState(()=>startingFour(team,people,stroke))
  const field=ghosts(team.category,stroke),path=cupPath(field)
  const stats=team.stats[stroke]||{round:0,starts:0,wins:0}
  const stage=path[stats.round]
  const problem=rosterProblem(team.category,team.members,people)||rosterProblem(team.category,ids,people)
  const history=team.results.filter(r=>r.stroke===stroke)
  const roster=team.members.map(id=>people.find(p=>p.id===id)).filter(Boolean)
  const launch=ghost=>send('race',{ids,stroke,mode:stage?.id===ghost.id?'cup':'direct',opponent:ghost.id,target:ghost.total})
  const rows=cupStandings(team,data.rivals||[],stroke)
  const own=rows.find(r=>r.own)
  const target=rows.filter(r=>!r.own&&(!own||r.total<own.total)).at(-1)||rows.find(r=>!r.own)
  const training=exchanges(team)
  const trained=training.day===data.today
  const name=id=>roster.find(p=>p.id===id)?.nickname||'Saknas'
  function swap(i,id){
    const next=ids.slice(),at=ids.indexOf(id)
    if(at>=0)next[at]=next[i]
    next[i]=id
    set(next)
  }
  return <>
    <div className="nc-panel">
      <div className="lc-line">
        <div className="nc-kit"><Crest team={team}/><div>
          <small>Ditt lag · {cupClasses[team.category]}</small><h3>{team.name}</h3>
          <small>{roster.map(p=>p.nickname+(p.id===me?' (du)':'')).join(' · ')}</small>
        </div></div>
        <div className="nc-place"><small>{cupEvents[stroke]} · {own?'Plats '+own.rank+' av '+rows.length:'Ej rankat'}</small>
          <b>{own?'Lag-PB '+kmTime(own.total):'Simma ert första lopp'}</b></div>
      </div>
      <Choices items={{race:'Simma lopp',board:'Topplista',team:'Mitt lag'}} value={mode} change={choose} label="Cupmeny"/>
      {problem&&<p role="alert">{problem} {mode!=='team'&&'Öppna Mitt lag för att ändra truppen.'}</p>}
      {mode==='team'?<>
        <div className="lc-line">
          <strong>{team.members[0]===me?'Du är kapten':'Kapten · '+name(team.members[0])} · {team.members.length} i truppen</strong>
          {team.members[0]===me&&<button type="button" onClick={edit}>Ändra lag</button>}
        </div>
        <div className="nc-feeling">
          <div className="lc-line"><h3>Växlingar</h3><b>{seconds(training.time)} per växling</b></div>
          <progress aria-label="Växlingsträning" max="8" value={training.level}/>
          <div className="lc-line"><small>0,60 s · Nytt lag</small><small>0,40 s</small><small>0,20 s · Max</small></div>
          <p>Träna tillsammans en gång per dag. Alla tre växlingar blir 0,05 s snabbare i både frisim och medley. En lagkamrat räcker för att starta passet.</p>
          {training.level>0&&<p role="status">Ni har tränat {training.level} av 8 pass och sparar {seconds(training.level*15)} per lopp.</p>}
          <button type="button" className="sc-primary" disabled={!!problem||trained||training.level===8} onClick={()=>send('train')}>
            {training.level===8?'Fulltränat':trained?'Klart idag · Träna igen imorgon':'Träna växlingar → '+seconds(training.time-5)}
          </button>
        </div>
        <p><b>Lagkänsla</b> · När startfyran lär känna varandra i Klubbrummet kan en simmare ibland kapa 1–2 s på sin sträcka. De tre första samtalen per par räknas. Chansen är högst 20 % per lopp.</p>
        <div><button type="button" onClick={()=>window.confirm('Lämna '+team.name+'? Dina repriser försvinner.'+
          (demo||team.members.length===1?' Laget tas bort.':team.members[0]===me?' Nästa simmare blir kapten.':''))&&send('leave')}>Lämna laget</button></div>
      </>:<>
        <details className="nc-fold">
          <summary>Startordning · {ids.map(name).join(' → ')}</summary>
          <div className="nc-legs">{ids.map((id,i)=><label key={i}>{i+1} · {strokeName(strokeForLeg(stroke,i))}
            <select value={id||''} onChange={e=>swap(i,e.target.value)}>
              {!id&&<option value="">Saknas</option>}
              {roster.map(p=><option key={p.id} value={p.id}>{p.nickname} · {playerCategory(p.model)==='Dam'?'T':'K'}</option>)}
            </select></label>)}</div>
          <small>Välj en lagkamrat för att byta plats eller sätta in en reserv.</small>
        </details>
        {mode==='race'?<>
          <div className="nc-feeling">
            <div className="lc-line"><div className="nc-kit"><Crest club={target}/><div>
              <small>{!own?'Första utmaningen':own.rank===1?'Försvara förstaplatsen':'Nästa lag att slå'}</small>
              <h3>{target.name} · {kmTime(target.total)}</h3>
              {own&&<small>{own.total>target.total?'Kapa '+seconds(own.total-target.total+1)+' för att gå förbi.':'Ert lag-PB är '+gap(own.total-target.total)+'.'}</small>}
            </div></div>
            <button type="button" className="sc-primary" disabled={!!problem} onClick={()=>launch(target)}>Simma 4 × 100 m →</button></div>
            <p>Simma när ni vill. Er bästa lagtid avgör placeringen. Välj valfritt motstånd på topplistan.</p>
          </div>
          <div className="lc-line"><span>{stats.wins} av {stats.starts} vunna · Ingen energi krävs</span>
            <button type="button" onClick={()=>choose('team')}>Växlingar · {seconds(training.time)} →</button></div>
          <details className="nc-fold"><summary>Medaljer · {stats.round} av 5</summary>
            <div className="nc-steps">{path.map((r,i)=><div key={r.medal} className={i<stats.round?'won':i===stats.round?'next':''}>
              <Crest club={r}/><strong>{i<stats.round?'✓ ':''}{r.medal}</strong><small>{r.name}</small><b>{kmTime(r.total)}</b></div>)}</div>
            {stage&&<button type="button" disabled={!!problem} onClick={()=>launch(stage)}>Utmana {stage.name} om {stage.medal.toLowerCase()}</button>}
          </details>
        </>:<>
          <h3>Topplista · {cupClasses[team.category]} · {cupEvents[stroke]}</h3>
          <p>Klubbarnas tider och synliga avatarlags bästa lopp. Lika tid ger delad plats. Ni tävlar mot sparade tider, så bara ert eget resultat kan ändras.</p>
          {rows.map(g=><div key={g.id} className={'nc-rank'+(g.own?' nc-own':'')}>
            <span>{g.rank}</span><Crest club={g}/><strong>{g.name}<small>{g.own?'Ditt lag':g.avatar?'Avatarlag':sources[g.source]}</small></strong>
            <b>{kmTime(g.total)}</b>
            {!g.own&&<button type="button" aria-label={'Utmana '+g.name} disabled={!!problem} onClick={()=>launch(g)}>Utmana</button>}
          </div>)}
        </>}
      </>}
      <details className="nc-fold"><summary>Senaste lopp och 3D-repriser · {history.length}</summary>
      {!history.length&&<p>Här sparas upp till åtta repriser per gren.</p>}
      {history.map(r=><div className="lc-line" key={r.number}>
        <div className="nc-kit"><Crest club={r.ghost}/><div><strong>{r.ghost.name} · {kmTime(r.total??r.entries[0].total)}</strong>
          <small>{r.date} · {r.mode==='direct'?'Direktduell':'Cup'} · {gap((r.total??r.entries[0].total)-r.ghost.total)}
            {r.medal&&' · 🏅 '+r.medal}{r.best&&' · Nytt lag-PB'}</small></div></div>
        <button type="button" onClick={()=>send('replay',{number:r.number})}>3D-repris</button>
      </div>)}
      </details>
    </div>
  </>
}

export default function NorrlandCup({player,save,demo}){
  const [mode,choose]=useState('race')
  const [session]=useState(()=>demo?practiceCup(demo):null)
  const [data,update]=useState(null),[error,warn]=useState(''),[busy,wait]=useState(false)
  const [selected,select]=useState(null),[editing,edit]=useState(false),[stroke,change]=useState('freestyle')
  const [replay,show]=useState(null)
  const lock=useRef(false),top=useRef(null)
  const me=data?.me,own=data?.people.find(p=>p.id===me)
  const single=data?.teams.find(t=>t.category!=='Mixed')?.category||(own&&playerCategory(own.model))
  const preferMixed=own&&!selected&&!data.teams.length&&(suggestedFour(me,data.people,'Mixed')||
    data.people.filter(p=>!p.single&&playerCategory(p.model)===single).length<4&&
    data.people.some(p=>!p.mixed&&playerCategory(p.model)!==single))
  const category=selected||data?.teams[0]?.category||(preferMixed?'Mixed':single)
  const team=data?.teams.find(t=>t.category===category)
  const request=(action,body={})=>{
    const input={action:'km-cup-'+action,gameId:player.gameId,...body}
    return session?session(input):save(input)
  }
  async function send(action,body={}){
    if(lock.current)return
    lock.current=true
    wait(true);warn('');show(null)
    try{
      const payload={id:team?.id,revision:team?.revision,...body}
      if(action==='replay')show(await request('replay',payload))
      else{
        const result=action!=='list'&&await request(action,payload)
        const next=await request('list',{standings:true})
        update(next);edit(false)
        if(action==='create'){select(body.category);choose('race')}
        if(action==='leave'){select(null);choose('race')}
        if(action==='race'){
          const fresh=next.teams.find(t=>t.id===result.id)
          if(fresh){
            const position=(t,list)=>cupStandings(t,list.rivals||[],stroke).find(r=>r.own)?.rank
            const before=position(team,data),after=position(fresh,next)
            const detail=await request('replay',{id:fresh.id,revision:fresh.revision,number:result.number})
            show({...detail,position:after&&(before&&before!==after?'Plats '+before+' → '+after:'Plats '+after)+' · Lag-PB '+kmTime(fresh.stats[stroke].best)})
          }
        }
      }
    }catch(e){
      if([401,403].includes(e.status))update(null)
      warn(e.message||'Kunde inte hämta cupen. Försök igen.')
    }finally{
      wait(false);lock.current=false
      if(action!=='list')top.current?.scrollIntoView({block:'start'})
    }
  }
  useEffect(()=>{send('list')},[])
  return <section className="km nc" ref={top}>
    <div className="km-banner"><div><Cup/><span><small>Kortbana · 25 m</small><h2>Norrlandscupen</h2>
      <p>4 × 100 m · Två grenar · 17 klubbar</p></span></div></div>
    {error&&<p role="alert">{error}</p>}
    {busy&&<p role="status">Hämtar cupen…</p>}
    <fieldset className="km-field" disabled={busy}>
      <div className="lc-line">
        {own&&<Choices label="Lagklass" items={Object.fromEntries([single,'Mixed'].map(c=>[c,cupClasses[c]+' · '+(data.teams.find(t=>t.category===c)?.name||'Skapa lag')]))} value={category}
          change={c=>{select(c);choose('race');edit(false);show(null)}}/>}
        <Choices items={cupEvents} value={stroke} change={s=>{change(s);show(null)}} label="Gren"/>
        <button type="button" onClick={()=>send('list')}>Uppdatera ↻</button>
      </div>
      {replay&&<Result position={replay.position} replay={replay} me={me} close={()=>show(null)}/>}
      {own&&!replay&&(team&&!editing?<Race key={team.id+':'+stroke+':'+team.revision} {...{team,data,stroke,send,demo,mode,choose}} edit={()=>{edit(true);show(null)}}/>:
        <Builder key={category} {...{team,data,category,send}} cancel={team?()=>edit(false):null}/>)}
      <p>Klubbtider från 2024–2026. Endast klubbar med en tid i grenen visas.</p>
    </fieldset>
  </section>
}
