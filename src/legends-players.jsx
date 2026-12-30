import { useLevelRules } from './legends-studio-context.js'
import { xpForLevel,careerStage,stageNames } from '../shared/legends-levels.js'
import React,{useEffect,useRef,useState} from 'react'
import { apiRequest } from './api-request.js'
import { legendsUrl } from './swim-legends.jsx'
import { Figure,Lineups,practiceId,date,weekLabel } from './legends-club.jsx'
import { practiceClub } from './legends-club-demo.js'
import { teamBadges } from './legends-team-badges.js'
import { strokeForLeg,relayTime } from './legends-relay.js'
import { useComparisonClock,useComparisonFigure } from './legends-comparison.js'
import { careerProgress } from './legends-graphics/development.js'
import { planningAddDays } from '../shared/weekly-planning.js'
import { classLabel } from '../shared/legends-special.js'
import { playerCategory,favoriteStrokes,options,strokeName } from '../shared/legends-player.js'
import { clubColors,placement } from '../shared/legends-club.js'
import { reviewPlayerEdit,skillValue,energyGrantLimit,energyGrantOptions } from '../shared/legends-player-card.js'
import { LEGENDS_COIN_GRANT_LIMIT } from '../shared/swim-legends.js'
import './legends-players.css'

const format=n=>n.toLocaleString('sv-SE')
const fresh=()=>({coins:'',energy:'',skills:{}})
const numeric=value=>/^\d+$/.test(value)?Number(value):NaN

function practiceCard(person){
  const xp=xpForLevel(person.level)
  const progress=careerProgress({real:{distance:xp/2,gym:xp/2},played:{turn:xp/2,jump:xp/2}})
  return {raceClass:person.model.raceClass,favoriteStroke:person.model.favoriteStroke??null,nickname:person.nickname,level:progress.level,xp:progress.xp,gainz:progress.gainz,
    coins:850,energy:75,trainingRevision:0,skills:Object.fromEntries(progress.scores.map(s=>[s.id,{label:s.label,trained:s.value,offset:0}]))}
}

function Team({person,board,full}){
  const spot=board&&placement(board.teams,person.id)
  if(!spot)return <span className="pc-team">{board?'Reserv':'Inget lag ännu'}</span>
  const team=board.teams[spot.team],time=board.splits[person.id]
  return <span className="pc-team" style={{color:clubColors[team.color]}}>
    <svg viewBox="0 0 32 30" fill="currentColor" aria-hidden="true"><path d={teamBadges[team.crest]}/></svg>
    {team.name} · {full?'Sträcka ':''}{spot.leg+1}
    {full&&' · '+strokeName(strokeForLeg(board.event,spot.leg))+(time?' · '+relayTime(time):'')}
  </span>
}

function Portrait({person}){
  const [playing,play]=useState(()=>!window.matchMedia('(prefers-reduced-motion: reduce)').matches)
  const clock=useComparisonClock('idle',playing)
  const {ref,artist,retry}=useComparisonFigure(clock,person.model,person)
  return <div className="pc-stage">
    <canvas ref={ref} role="img" aria-label={'Klubbstil för '+person.nickname}/>
    {artist===false?<button type="button" onClick={retry}>Ladda om bilden</button>:
      <button type="button" onClick={()=>play(!playing)}>{playing?'Ⅱ Pausa':'▷ Visa rörelse'}</button>}
  </div>
}

function EditValues({card,draft,change,review,cancel,confirm}){
  const update=(id,value)=>change({...draft,[id]:value})
  const train=(id,value)=>update('skills',{...draft.skills,[id]:value})
  return <>
    <label className="pc-specialty">Favoritsimsätt
      <select value={draft.favoriteStroke??card.favoriteStroke??''} onChange={e=>update('favoriteStroke',e.target.value)}>
        {!card.favoriteStroke&&<option value="">Ej valt</option>}
        {favoriteStrokes.map(id=><option key={id} value={id}>{strokeName(id)}</option>)}
      </select>
    </label>
    <div className="pc-grants">
      <label>Ge spelmynt<input type="text" inputMode="numeric" placeholder="0" value={draft.coins}
        onChange={e=>update('coins',e.target.value)}/><small>Upp till {format(LEGENDS_COIN_GRANT_LIMIT)} mynt</small></label>
      <label>Ge energi<input type="text" inputMode="numeric" placeholder="0" value={draft.energy}
        onChange={e=>update('energy',e.target.value)}/><small>Upp till {format(energyGrantLimit)} energi</small></label>
    </div>
    <div className="lc-line">
      <h3>Egenskaper</h3>
      <button type="button" onClick={()=>update('skills',Object.fromEntries(Object.keys(card.skills).map(id=>[id,null])))}>
        Återgå till tränade värden
      </button>
    </div>
    <div className="pc-edit">
      {Object.entries(card.skills).map(([id,skill])=>{
        const current=draft.skills[id]
        const value=current===undefined?skillValue(skill):current===null?skill.trained:current
        return <label key={id}><span>{skill.label}<small>Tränat {skill.trained}</small></span>
          <input type="range" min="0" max="100" step="1" value={value}
            onChange={e=>train(id,e.target.valueAsNumber)}/><b>{value}</b></label>
      })}
    </div>
    <p>Träningen fortsätter att räknas. Justeringen gäller nya testlopp och nya startlistor. Redan sparade lopp påverkas inte.</p>
    {!review&&<p role="alert">Ange hela tal inom gränserna för mynt och energi.</p>}
    <div className="lc-line"><button type="button" onClick={cancel}>Avbryt</button>
      <button type="button" className="sc-primary" disabled={!review?.edits.length} onClick={confirm}>Granska ändringar →</button></div>
  </>
}

function EnergyGrant({card,draft,change,review,cancel,confirm}){
  const valid=!!review?.edits.length
  const enter=energy=>change({...draft,energy})
  return <div className="pc-energy">
    <h3>Lägg till energi</h3>
    <div className="pc-energy-meter" role="status">
      <span>Saldo nu<b>{format(card.energy)}</b></span>→<span>Nytt saldo<b>{valid?format(review.next.energy):'–'}</b></span>
    </div>
    <div className="pc-amounts" role="group" aria-label="Välj mängd">
      {energyGrantOptions.map(n=><button type="button" key={n} aria-pressed={valid&&Number(draft.energy)===n}
        onClick={()=>enter(String(n))}>+{format(n)}</button>)}
    </div>
    <label>Extra energi<input type="text" inputMode="numeric" placeholder={'1–'+energyGrantLimit} value={draft.energy}
      aria-invalid={!!draft.energy&&!valid} onChange={e=>enter(e.target.value)}/></label>
    {!!draft.energy&&!valid?<p role="alert">Ange ett heltal mellan 1 och {energyGrantLimit}.</p>:
      <p>Energin sparas i reserven. XP, Gainz och mynt är oförändrade.</p>}
    <div className="lc-line"><button type="button" onClick={cancel}>Avbryt</button>
      <button type="button" className="sc-primary" disabled={!valid} onClick={confirm}>Granska →</button></div>
  </div>
}

export function PlayerCard({person,profile,data,practice,code,close,updated,energyOnly=false}){
  const dialog=useRef(null),summary=useRef(null),lock=useRef(false)
  const [card,setCard]=useState(null)
  const [draft,change]=useState(()=>energyOnly?{...fresh(),energy:String(energyGrantLimit)}:fresh())
  const [mode,setMode]=useState(energyOnly?'energy':'show')
  const [quick,setQuick]=useState(energyOnly)
  const [receipt,tell]=useState('')
  const [error,fail]=useState('')
  const [refresh,reload]=useState(0)
  const name=profile?.displayName||profile?.username||person.nickname
  const base=options.avatar[person.model.avatar]
  const levels=useLevelRules()
  const url=legendsUrl+'&tester='+encodeURIComponent(person.profileId)+'&member='+encodeURIComponent(person.id)+'&group='+encodeURIComponent(data.groupId)
  const changes={coins:numeric(draft.coins||'0'),energy:numeric(draft.energy||'0'),skills:draft.skills,...(draft.favoriteStroke&&{favoriteStroke:draft.favoriteStroke})}
  const review=card&&reviewPlayerEdit(card,changes)
  const saving=mode==='saving'
  useEffect(()=>{
    const node=dialog.current
    node.showModal()
    return ()=>node.close()
  },[])
  useEffect(()=>{
    if(practice){setCard({...practiceCard(person),...person.card});return}
    const controller=new AbortController()
    const {signal}=controller
    apiRequest(url,code,{signal}).then(({card})=>{
      if(signal.aborted)return
      if(card?.member!==person.id||card.profileId!==person.profileId||card.nickname!==person.nickname)
        throw new Error('Spelaren har ändrats. Uppdatera gruppen.')
      setCard(card)
    }).catch(e=>{if(!signal.aborted)fail(e.message)})
    return ()=>controller.abort()
  },[url,code,refresh,practice,person])
  function move(to){
    setMode(to)
    dialog.current.scrollTop=0
    summary.current.focus({preventScroll:true})
  }
  function dismiss(){
    const preset=energyOnly&&mode==='energy'&&draft.energy===String(energyGrantLimit)
    if(!lock.current&&(preset||mode==='show'||!review?.edits.length||window.confirm('Lämna dina osparade spelvärden?')))close()
  }
  async function save(){
    if(lock.current||mode!=='review'||!review?.edits.length)return
    lock.current=true
    setMode('saving')
    try{
      const result=practice?{card:{...review.next,trainingRevision:card.trainingRevision+1}}:await apiRequest(url,code,{
        method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({action:'adjust-player',confirmed:true,snapshot:card,changes}),
      })
      const next=result.card
      if(!next||next.trainingRevision!==card.trainingRevision+1||next.member!==card.member||next.profileId!==card.profileId)throw new Error()
      setCard(next)
      updated(person,next)
      tell(quick?name+' fick '+changes.energy+' energi. Nytt saldo '+format(next.energy)+(practice?' i övningsläget.':'.'):practice?'Ändrat i övningsläget.':'Sparat för '+name+'. Simmaren ser ändringarna när spelet öppnas igen.')
    }catch(e){
      fail(e.status?e.message:'Ändringen kunde inte bekräftas. Kontrollera värdena innan du försöker igen.')
      setCard(null)
    }finally{
      change(fresh());move(energyOnly?'receipt':'show');lock.current=false
    }
  }
  return <dialog className="pc-dialog" aria-labelledby="pc-name" ref={dialog} onCancel={event=>{event.preventDefault();dismiss()}}>
    <div className="sc-game lc-club"><div className="lc-body">
      <div className="lc-line lc-title">
        <div><small>{practice?'Övningsläge':data.group} · Spelarkort</small><h2 id="pc-name">{name}</h2></div>
        <button type="button" disabled={saving} onClick={dismiss}>Stäng ×</button>
      </div>
      <div className="pc-detail" data-mode={mode}>
        <Portrait person={person}/>
        <div className="pc-summary" tabIndex={-1} ref={summary}>
          <div className="lc-line"><h3>{person.nickname}</h3><b>Avatarnivå {card?.level??person.level}</b></div>
          <p>{base!==person.nickname&&base+' · '}{options.style[person.model.style]} · {classLabel(playerCategory(person.model))} · {stageNames[careerStage(card?.level??person.level,levels)]}{(card?card.favoriteStroke:person.model.favoriteStroke)&&' · '+strokeName(card?card.favoriteStroke:person.model.favoriteStroke)}</p>
          {!energyOnly&&<Team person={person} board={data.board} full/>}
          {error?<><p role="alert">{error}</p><button type="button" onClick={()=>{fail('');move(energyOnly?'energy':'show');reload(refresh+1)}}>Hämta igen</button></>:
            !card?<p role="status">Hämtar spelvärden…</p>:mode==='receipt'?<>
              <p role="status" className="lc-success">{receipt}</p>
              <button type="button" className="sc-primary" onClick={close}>Klart</button>
            </>:mode==='energy'?<EnergyGrant {...{card,draft,change,review}} confirm={()=>move('review')}
              cancel={()=>{if(energyOnly)return close();change(fresh());move('show')}}/>:mode==='show'?<>
              <div className="pc-values">
                {[[card.xp,'XP'],[card.gainz,'Gainz'],[card.coins,'Mynt'],[card.energy,'Energi']].map(([value,label])=>
                  <div key={label}><strong>{format(value)}</strong><small>{label}</small></div>)}
              </div>
              <button type="button" className="pc-add-energy" onClick={()=>{tell('');setQuick(true);move('energy')}}>+ Lägg till energi</button>
              <h3>Egenskaper</h3>
              <div className="pc-bars">
                {Object.entries(card.skills).map(([id,skill])=>
                  <div key={id}><span>{skill.label}</span><div><i style={{width:skillValue(skill)+'%'}}/></div>
                    <b>{skillValue(skill)}</b>{!!skill.offset&&<small>Tränat {skill.trained} · Tränare {skill.offset>0?'+':''}{skill.offset}</small>}</div>)}
              </div>
              {receipt&&<p role="status" className="lc-success">{receipt}</p>}
              <button type="button" className="sc-primary" onClick={()=>{tell('');setQuick(false);move('edit')}}>Justera spelvärden</button>
            </>:mode==='edit'?<EditValues {...{card,draft,change,review}} confirm={()=>move('review')} cancel={()=>{change(fresh());move('show')}}/>:<>
              <h3>Granska ändringar</h3>
              <div className="pc-review">{review.edits.map(edit=><div key={edit.name}>
                <span>{edit.name}{edit.reset&&' · Återställ'}</span><b>{format(edit.before)} → {format(edit.after)}</b>
              </div>)}</div>
              <p>{practice?'Gäller bara övningsläget.':'Gäller spelet för '+name+(profile?.username?' ('+profile.username+')':'')+'. Simkoll-poäng och registrerade pass påverkas inte.'}</p>
              <div className="lc-line">
                <button type="button" disabled={saving} onClick={()=>move(quick?'energy':'edit')}>Tillbaka</button>
                <button type="button" disabled={saving} className="sc-primary" onClick={save}>{saving?'Sparar…':practice?'Prova ändringen':'Bekräfta och spara'}</button>
              </div>
            </>}
        </div>
      </div>
    </div></div>
  </dialog>
}

function GroupCards({code,group,offset,profiles,navigate,teams}){
  const practice=group===practiceId
  const [data,setData]=useState(null)
  const [selected,select]=useState(null)
  const [query,search]=useState('')
  const [error,fail]=useState('')
  const [refresh,reload]=useState(0)
  useEffect(()=>{
    if(practice){setData(practiceClub());return}
    const controller=new AbortController()
    const {signal}=controller
    const url=legendsUrl+'&club='+encodeURIComponent(group)+'&offset='+offset
    apiRequest(url,code,{signal}).then(result=>{
      if(signal.aborted)return
      if(result.groupId!==group||result.offset!==offset||!result.people)throw new Error('Kunde inte läsa gruppen.')
      setData(result)
    }).catch(e=>{if(!signal.aborted)fail(e.message)})
    return ()=>controller.abort()
  },[code,group,offset,practice,refresh])
  function update(person,card){
    setData(prev=>({...prev,people:prev.people.map(p=>p.id!==person.id?p:{...p,level:card.level,model:{...p.model,...(card.favoriteStroke&&{favoriteStroke:card.favoriteStroke})},...(practice&&{card})})}))
  }
  function refreshData(){setData(null);fail('');reload(n=>n+1)}
  if(error)return <div className="lc-line"><p role="alert">{error}</p><button type="button" onClick={refreshData}>Hämta igen</button></div>
  if(!data)return <p role="status">Hämtar spelare och lag…</p>
  const {board}=data
  const people=data.people.filter(p=>teams&&board?.wide?p.friends:!p.otherGroup||!teams&&p.together)
  const names=new Map(profiles.map(p=>[p.id,p]))
  const matches=people.filter(p=>{
    const profile=names.get(p.profileId)
    const team=board?.teams.find(t=>t.ids.includes(p.id))
    return [p.nickname,options.avatar[p.model.avatar],profile?.displayName,profile?.username,team?.name].some(s=>s?.toLowerCase().includes(query.trim().toLowerCase()))
  })
  return <>
    {practice&&<p className="lc-note">Övningsläge · Exempelspelare och lag. Ändringar försvinner när du lämnar gruppen.</p>}
    <div className="lc-line pc-tools">
      <div><h3>{data.group}{!teams&&people.some(p=>p.otherGroup&&p.together)&&' och betagruppen'} · {people.length} {people.length===1?'avatar':'avatarer'}</h3>
        <p>{date(data.week)} – {date(planningAddDays(data.week,6))} · {board?
          !board.published?'Utkast':board.simulated?'Simulerad lagkapp':'Publicerad lagkapp':'Ingen sparad lagkapp'}</p></div>
      {!teams&&people.length>0&&<input type="search" placeholder="Sök simmare, avatar eller lag" aria-label="Sök simmare, avatar eller lag" value={query} onChange={e=>search(e.target.value)}/>}
      {!practice&&<button type="button" onClick={refreshData}>Uppdatera ↻</button>}
    </div>
    {!people.length&&<p className="lc-note">Inga avatarer har delats än. Be simmarna öppna Klubbrummet och välja ”Ja, gå med”.</p>}
    {teams?<fieldset className="lc-field">
      {!board&&<p>{offset<0?'Ingen laguppställning sparades den veckan.':'Öppna Lagbyggaren för att skapa lag om fyra och spara uppställningen.'}</p>}
      <Lineups data={{...data,people}} coach profiles={profiles} inspect={select}/>
    </fieldset>:<>
      {!matches.length&&people.length>0&&<p role="status">Ingen träff. Prova ett annat namn.</p>}
      <div className="pc-gallery">{matches.map(person=>{
        const p=names.get(person.profileId)
        const spot=board&&placement(board.teams,person.id)
        return <button type="button" key={person.id} onClick={()=>select(person)} aria-haspopup="dialog"
          style={{'--team':spot?clubColors[board.teams[spot.team].color]:'var(--pale)'}}>
          <span className="pc-art"><b>Nivå {person.level}</b><Figure person={person}/></span>
          <strong>{person.nickname}</strong>
          <small>{person.otherGroup&&person.otherGroup+' · '}{p?.displayName||p?.username||options.style[person.model.style]}</small>
          <Team person={person} board={board}/>
        </button>
      })}</div>
    </>}
    <div className="lc-line pc-bottom">
      <p>Här visas spelare som har gått med i Klubbrummet. Simmaren väljer själv sitt utseende.</p>
      <div className="lc-line">
        {!practice&&<button type="button" onClick={()=>navigate('km',{series:true})}>Lagkappsserien →</button>}
        <button type="button" className="sc-primary" onClick={()=>navigate('club',{group,offset})}>Öppna Lagbyggaren →</button>
      </div>
    </div>
    {selected&&<PlayerCard person={selected} profile={names.get(selected.profileId)}
      data={selected.otherGroup?{...data,group:selected.otherGroup,groupId:selected.group}:data} code={code}
      practice={practice} close={()=>select(null)} updated={update}/>}
  </>
}

export default function PlayerDesk({groups,profiles,code,navigate}){
  const [chosen,choose]=useState('')
  const [offset,setOffset]=useState(0)
  const [teams,showTeams]=useState(false)
  const group=chosen===practiceId||groups.some(([id])=>id===chosen)?chosen:groups[0]?.[0]||''
  return <div className="sc-game lc-club pc-desk"><div className="lc-body">
    <div className="lc-line lc-title pc-head">
      <div><small>Swim Legends · Tränarvy</small><h2>Spelare & lag</h2></div>
      <label>Grupp<select value={group} onChange={e=>{choose(e.target.value);setOffset(0)}}>
        {!groups.length&&<option value="">Inget betaurval</option>}
        {groups.map(([id,label])=><option key={id} value={id}>{label}</option>)}
        <option value={practiceId}>Övningsläge</option>
      </select></label>
    </div>
    {!group?<div className="lc-line">
      <p>Välj en betagrupp eller enskilda simmare i en träningsgrupp under Inställningar.</p>
      <button type="button" onClick={()=>navigate('settings')}>Inställningar</button>
      <button type="button" className="sc-primary" onClick={()=>choose(practiceId)}>Prova med exempellag →</button>
    </div>:<>
      <div className="lc-line">
        <div className="lc-toggle" role="group" aria-label="Visa spelare eller lag">
          <button type="button" aria-pressed={!teams} onClick={()=>showTeams(false)}>Avatarer</button>
          <button type="button" aria-pressed={teams} onClick={()=>showTeams(true)}>Lagkappslag</button>
        </div>
        {group!==practiceId&&<div className="lc-toggle" role="group" aria-label="Lagkappsvecka">
          {weekLabel.map((label,i)=><button type="button" key={label} aria-pressed={offset===i-1} onClick={()=>setOffset(i-1)}>{label}</button>)}
        </div>}
      </div>
      <GroupCards key={group+'-'+offset} {...{group,offset,code,profiles,navigate,teams}}/>
    </>}
  </div></div>
}
