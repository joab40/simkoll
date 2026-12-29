import React,{useCallback,useEffect,useRef,useState} from 'react'
import { usePublished } from './legends-studio-context.js'
import { apiRequest } from './api-request.js'
import { legendsUrl } from './swim-legends.jsx'
import { distribute,lineupProblem,newTeam } from '../shared/legends-club.js'
import { currentRound,maxSeasonTeams,seasonMembers,seasonSettings,seasonStatuses } from '../shared/legends-season.js'
import { Lineups } from './legends-club.jsx'
import { HistoryContext } from './legends-history-entry.jsx'
import { exampleSeason } from './legends-season-demo.js'
import { SeriesBoard,shortDate } from './legends-season-board.jsx'
import './legends-season.css'

const list={action:'km-season-list'}
function draftFor(data,group_id,club_wide=false){
  const people=seasonMembers({group_id,club_wide},data.people)
  const count=Math.max(2,Math.min(4,Math.floor(people.length/4)))
  return {title:'Lagkappsserien '+data.today.slice(0,4),first_date:data.today,interval_weeks:2,group_id,club_wide,
    teams:distribute(people,Array.from({length:count},(_,i)=>newTeam(i)))}
}

function SeasonList({data,coach,send,create}){
  const {groups,seasons}=data
  return <>
    <div className="ls-banner">
      <small>SWIM LEGENDS · 4 × 50 M</small>
      <h2>Lagkappsserien</h2>
      <p>Alla möts i fritt och medley. Fyra avatarer per lag.</p>
      {coach&&<button type="button" className="sc-primary" disabled={!groups.length} onClick={create}>＋ Ny säsong</button>}
    </div>
    {!groups.length?<p>Välj en betagrupp eller enskilda betaspelare under Inställningar.</p>:
      !seasons.length&&<p>{coach?'Skapa er första säsong eller prova med fyra exempellag i övningsläget.':'Tränaren har inte publicerat en serie ännu.'}</p>}
    {seasons.map(s=><button type="button" key={s.id} className="km-meet"
      onClick={()=>send({action:'km-season-get',id:s.id})}>
      <span className="km-date"><b>{s.first_date.slice(8)}</b>{shortDate(s.first_date).split(' ')[1]}</span>
      <span><b>{s.title}</b><small>{s.club_wide&&'Klubblag · '}{groups.find(g=>g.id===s.group_id)?.name} · {s.first_date.slice(0,4)}</small></span>
      <span className="km-tag">{seasonStatuses[s.status]}</span><i>→</i>
    </button>)}
  </>
}

function Editor({draft,data,profiles,send,change,cancel}){
  const [reset,resetLineups]=useState(0)
  const s=data.season,locked=s?.status==='active'
  const {groups}=data
  const people=seasonMembers(draft,data.people).map(p=>draft.club_wide?{...p,otherGroup:groups.find(g=>g.id===p.group)?.name}:p)
  const members=new Set(people.map(p=>p.id))
  const reusable=(data.weekly||[]).filter(team=>team.ids.every(id=>members.has(id)))
  const update=edit=>change({...draft,...edit})
  const save=action=>{
    const {title,group_id,first_date,interval_weeks,teams}=draft
    return send({action,settings:{title,group_id,first_date,interval_weeks,teams,...(data.canMix&&{club_wide:!!draft.club_wide})}})
  }
  const event=locked&&currentRound(s)>=s.rounds.length/2?'medley':'freestyle'
  const problem=lineupProblem(draft.teams,people,true)
  let projection,invalid
  try{projection=seasonSettings(draft,people,data.breaks?.[draft.group_id]||[],false)}
  catch(e){invalid=e.message}
  return <>
    <div className="km-line km-split"><h2>{locked?'Ändra laguppställning':s?'Redigera säsong':'Ny säsong'}</h2>
      <button type="button" onClick={cancel}>Avbryt</button>
    </div>
    {!locked&&<section className="km-pane">
      <div className="km-form">
        <label>Seriens namn<input value={draft.title} maxLength={60} onChange={e=>update({title:e.target.value})}/></label>
        <label>{draft.club_wide?'Värdgrupp':'Träningsgrupp'}<select value={draft.group_id} onChange={e=>{
          if(draft.club_wide)return update({group_id:e.target.value})
          if(window.confirm('Byt grupp och fördela den nya gruppens simmare i lag?')){
            const {group_id,teams}=draftFor(data,e.target.value)
            update({group_id,teams})
          }
        }}>{groups.map(g=><option key={g.id} value={g.id}>{g.name} · {data.people.filter(p=>p.group===g.id).length} simmare</option>)}</select></label>
        <label>Första tävlingsdag<input type="date" value={draft.first_date} onChange={e=>update({first_date:e.target.value})}/></label>
        <label>Intervall<select value={draft.interval_weeks} onChange={e=>update({interval_weeks:Number(e.target.value)})}>
          {['Varje vecka','Varannan vecka','Var tredje vecka','Var fjärde vecka'].map((n,i)=><option value={i+1} key={n}>{n}</option>)}
        </select></label>
      </div>
      {data.canMix&&<div className="lc-sharing lc-across">
        <label><input type="checkbox" checked={!!draft.club_wide} onChange={e=>{
          if(!window.confirm('Byt urval och fördela simmarna i nya lag?'))return
          update({club_wide:e.target.checked,teams:draftFor(data,draft.group_id,e.target.checked).teams})
          resetLineups(value=>value+1)
        }}/>Blanda träningsgrupper</label>
        <small>{draft.club_wide?people.length+' spelare tillgängliga för blandade lag. Schemat följer värdgruppens viloveckor.':'Ta med betagruppen och spelare som delar sin avatar med andra träningsgrupper.'}</small>
      </div>}
      {projection&&<p className="km-hint">{projection.rounds.length} omgångar · {2*(draft.teams.length-1)} dueller per lag · 4 × 50 m i 25 m-bassäng. Viloveckor hoppas över.</p>}
      {projection&&<details><summary>Preliminärt schema · {projection.rounds[0].date} – {projection.rounds.at(-1).date}</summary>
        {projection.rounds.map((r,i)=><p key={i}>{r.date} · {i<projection.rounds.length/2?'Fritt':'Medley'} · {r.pairs.map(p=>p.ids.map(k=>draft.teams[k].name).join(' – ')).join(' / ')}</p>)}</details>}
    </section>}
    <div className="km-line km-split">
      <h3>{locked?'Sträckor och reserver':'Lagen'}</h3>
      {!locked&&reusable.length>=2&&reusable.length<=maxSeasonTeams&&<button type="button" onClick={()=>{
        if(window.confirm('Ersätta uppställningen med '+reusable.length+' lag från den senast publicerade veckolagkappen?')){
          resetLineups(value=>value+1)
          update({teams:reusable})
        }
      }}>Hämta från Lagbyggaren</button>}
    </div>
    <p>{locked?'Byten gäller kommande lopp. Varje lag behåller sina poäng och tidigare resultat.':
      'Välj 2–8 lag. Varje simmare kan ta en sträcka. Vid udda antal lag turas lagen om att stå över.'}</p>
    <Lineups key={draft.group_id+'-'+reset} coach km lockedTeams={locked} teamLimit={maxSeasonTeams} teamMin={2} data={{week:draft.first_date,people}}
      draft={{teams:draft.teams,event}} edit={({teams})=>update({teams})} profiles={profiles}/>
    <div className="km-foot">
      <p>{invalid||problem||(locked?'Ändringarna syns direkt i Klubbrummet.':'När du publicerar låses lagen och schemat. Du kan flytta omgångar och byta simmare senare.')}</p>
      <div className="km-line">
        {!locked&&<button type="button" disabled={!!invalid} onClick={()=>save('km-season-save')}>Spara utkast</button>}
        <button type="button" className="sc-primary" disabled={!!invalid||!!problem}
          onClick={()=>locked?send({action:'km-season-teams',teams:draft.teams}):save('km-season-open')}>
          {locked?'Spara uppställning':'Publicera säsong →'}
        </button>
      </div>
    </div>
    {s&&!locked&&<button className="km-delete" type="button" onClick={()=>window.confirm('Ta bort utkastet '+s.title+'?')&&send({action:'km-season-delete'})}>Ta bort utkast</button>}
  </>
}

export default function SeasonDesk({code,coach=false,profiles=[],player,save,guard,series,demo,demoOnly,switchMode}){
  const techniques=usePublished('technique')?.value
  const [session]=useState(()=>demo?exampleSeason(player,techniques):null)
  const [data,setData]=useState(null)
  const [draft,setDraft]=useState(null)
  const [dirty,setDirty]=useState(false)
  const [error,setError]=useState('')
  const [busy,setBusy]=useState(false)
  const [note,setNote]=useState('')
  const top=useRef(null),active=useRef(false),lock=useRef(false)
  const s=data?.season
  const request=useCallback(payload=>session?session(payload):coach?
    apiRequest(legendsUrl,code,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)}):
    save({...payload,gameId:player.gameId}),[session,coach,code,save,player?.gameId])
  const leave=()=>!lock.current&&(!dirty||window.confirm('Lämna dina osparade ändringar?'))
  useEffect(()=>{
    if(!guard)return
    guard.current=leave
    return ()=>{guard.current=null}
  },[guard,dirty])
  useEffect(()=>{
    active.current=true
    send(list,true)
    return ()=>{active.current=false}
  },[])
  async function send(input,auto=false){
    if(lock.current)return
    lock.current=true
    setBusy(true);setError('');setNote('')
    const action=input.action
    try{
      let next=await request({...s&&{id:s.id,revision:s.revision},...input})
      if(next.deleted)next=await request(list)
      if(auto&&next.seasons?.length===1&&next.seasons[0].status!=='draft')next=await request({action:'km-season-get',id:next.seasons[0].id})
      if(!active.current)return
      setData(next)
      setDraft(next.season?.status==='draft'?next.season:null)
      setDirty(false)
      setNote({'km-season-save':'Utkast sparat. Bara tränare kan se serien.',
        'km-season-open':'Säsongen är publicerad i Klubbrummet.','km-season-teams':'Uppställningen är uppdaterad.',
        'km-season-challenge':'Utmaningen syns hos motståndarlaget.','km-season-accept':'Utmaningen är accepterad.',
        'km-season-move':'Schemat har flyttats.','km-season-run':'Resultaten är låsta. Granska loppen innan du publicerar.',
        'km-season-publish':'Resultaten och tabellen är publicerade i Klubbrummet.'}[action]||'')
      if(!auto&&!['km-season-challenge','km-season-accept'].includes(action))top.current?.scrollIntoView({block:'start'})
      return true
    }catch(e){
      if(!active.current)return
      if([401,403,404].includes(e.status)){setData(null);setDraft(null);setDirty(false)}
      setError(e.message||'Kunde inte hämta serien.')
    }finally{
      lock.current=false
      if(active.current)setBusy(false)
    }
  }
  const refresh=()=>leave()&&send(s?{action:'km-season-get',id:s.id}:list)
  function edit(value){setDraft(value);setNote('');setError('');top.current?.scrollIntoView({block:'start'})}
  return <HistoryContext.Provider value={{request,coach,demo}}>
    <div className="km ls-season" ref={top}>
      <div className="km-line km-split">
        <div className="km-line">
          {coach&&!demoOnly&&<button type="button" onClick={()=>leave()&&series()}>← Tävlingar</button>}
          {s&&!draft&&<button type="button" onClick={()=>leave()&&send(list)}>Alla säsonger</button>}
        </div>
        <div className="km-line">
          {coach&&!demoOnly&&<button type="button" onClick={()=>leave()&&switchMode()}>{demo?'Till mina serier':'Övningsläge'}</button>}
          {!draft&&!demo&&<button type="button" disabled={busy} onClick={refresh}>Uppdatera ↻</button>}
        </div>
      </div>
      {demo&&coach&&<p className="km-hint">Övningsläge · Prova båda lagens svar och kör hela serien. Ingenting sparas när du lämnar vyn.</p>}
      {busy&&<p role="status">Uppdaterar serien…</p>}
      {note&&<p role="status" className="lc-success">{note}</p>}
      {error&&<div className="km-line"><p role="alert">{error}</p><button type="button" onClick={refresh}>Hämta igen</button></div>}
      {data&&<fieldset disabled={busy} className="km-field">
        {draft?<Editor {...{data,draft,profiles,send}} cancel={()=>{if(leave()){if(s?.status==='draft')send(list);else{edit(null);setDirty(false)}}}}
          change={value=>{setDraft(value);setDirty(true);setNote('');setError('')}}/>:
          s?<SeriesBoard key={s.id} {...{data,coach,demo,request,send}} edit={()=>edit(s)}/>:
          <SeasonList {...{data,coach,send}} create={()=>{
            const beta=data.people.filter(p=>p.together)
            edit(draftFor(data,beta[0]?.group||data.groups[0].id,new Set(beta.map(p=>p.group)).size>1))
          }}/>}
      </fieldset>}
    </div>
  </HistoryContext.Provider>
}
