import React,{useEffect,useLayoutEffect,useRef,useState} from 'react'
import { careerStage,stageNames } from '../shared/legends-levels.js'
import { eventLabel,kmTime } from '../shared/legends-km-engine.js'
import { trialEvents,trialKey,recordsFor } from '../shared/legends-trials.js'
import { hundredths } from '../shared/legends-trial-analysis.js'
import { Illustration } from './legends-illustration.jsx'
import { useDuelOpponents } from './legends-duels.jsx'
import { ChallengeButton,ChallengeCard } from './legends-challenges.jsx'
import { Hangout, HangoutLink } from './legends-hangout.jsx'
import { practiceSquads } from './legends-world.js'

const letters=['A','B']
const face=person=><Illustration model={person.model} view="face"/>
const stage=(person,levels)=>stageNames[careerStage(person.level,levels)]+' · Nivå '+person.level

function Team({friends,player,relay,save}){
  const {teams,team,select,toggle,people,show}=friends
  const [busy,wait]=useState(false)
  const [error,fail]=useState('')
  const active=useRef(false)
  useEffect(()=>{
    active.current=true
    return ()=>{active.current=false}
  },[])
  const picks=teams[team]
  const full=picks.length===3
  const other=1-team
  async function start(){
    wait(true)
    try{
      const latest=save?(await save({action:'world-open'})).people:people
      if(!active.current)return
      const members=practiceSquads([picks.map(p=>p.id)],latest)[0]
      if(members.length!==picks.length){
        fail('Laget har ändrats. Hämta gruppen igen.')
        return
      }
      relay([0,1,2].map(i=>members[i]||null))
    }catch{fail('Kunde inte kontrollera laget. Försök igen.')}
    finally{wait(false)}
  }
  return <>
    <div className="hw-tabs" role="group" aria-label="Välj övningslag">
      {teams.map((list,i)=><button type="button" key={i} aria-pressed={i===team} disabled={busy}
        onClick={()=>{fail('');select(i)}}>Lag {letters[i]} · {list.length+1}/4</button>)}
    </div>
    <div className="hw-team">
      {[player,picks[0],picks[1],picks[2]].map((p,i)=><div key={i}>
        <div>{p?face(p):<span>{i+1}</span>}</div><b>{i===0?'Du':p?.nickname||'Ledig'}</b>
      </div>)}
    </div>
    <p>Du startar i båda övningslagen. Lediga sträckor fylls med övningssimmare. Lagen finns kvar tills du stänger spelet.</p>
    <button type="button" className="sc-primary" disabled={busy} onClick={start}>Öva 4 × 25 m med lag {letters[team]} →</button>
    {error&&<button type="button" onClick={friends.reload}>{error}</button>}
    <div className="hw-list">{people.map(p=>{
      const chosen=picks.some(m=>m.id===p.id)
      const move=teams[other].some(m=>m.id===p.id)
      return <div key={p.id}>
        <button type="button" onClick={()=>show(p.id)}>{face(p)}<span>{p.nickname}
          <small>{p.otherGroup&&p.otherGroup+' · '}{move?'Lag '+letters[other]:chosen?'Sträcka '+(picks.indexOf(p)+2):'Nivå '+p.level}</small></span></button>
        <button type="button" aria-pressed={chosen} disabled={busy||full&&!chosen}
          aria-label={(chosen?'Ta bort ':move?'Flytta ':'Lägg till ')+p.nickname} onClick={()=>toggle(p.id)}>
          {chosen?'Ta bort':move?'Flytta hit':'+ Lägg till'}</button>
      </div>
    })}</div>
  </>
}

function Group({friends,levels,demo}){
  const {people,items,visible,share,show}=friends
  return <>
    <HangoutLink friends={friends}/>
    <p>Avatarerna promenerar även när spelarna är offline. En grön prick betyder att kompisen valt att visa sin närvaro här.</p>
    {!demo&&<label className="hw-share"><input type="checkbox" checked={visible} onChange={e=>share(e.target.checked)}/>
      <span>Visa att jag är här<small>{people.some(p=>p.together)?'För min grupp och betagruppen under det här kartbesöket.':'Bara för min grupp under det här kartbesöket.'}</small></span></label>}
    <div className="hw-list">{people.map(p=>{
      const invite=items.some(i=>i.peer===p.id&&i.incoming&&!i.result)
      return <div key={p.id}>
        <button type="button" onClick={()=>show(p.id)}>{face(p)}
          <span>{p.nickname} {p.here&&<i className="hw-here"/>}<small>{p.otherGroup&&p.otherGroup+' · '}{stage(p,levels)}</small></span>
          {p.wave&&<b>Vinkar 👋</b>}{invite&&<b>Duell!</b>} →
        </button>
      </div>
    })}</div>
    {!people.length&&<p>Här dyker dina klubbkompisar upp. Du kan välja att synas för fler grupper i Klubbrummet.</p>}
  </>
}

function Duel({person,player,book,box,save,go,club}){
  const initial=player.model.favoriteStroke
  const [pool,course]=useState(25)
  const [key,pick]=useState(trialKey(25,{distance:initial==='medley'?100:50,stroke:initial||'freestyle'}))
  const events=trialEvents(pool)
  const event=events.find(e=>trialKey(pool,e)===key)||events[0]
  const {data,refresh}=useDuelOpponents(true,save,player,event,pool)
  const best=recordsFor(book,trialKey(pool,event)).best
  const peer=data?.people?.find(p=>p.id===person.id)
  const gap=best&&peer?.total?best.total-peer.total:null
  function select(n){
    const next=trialEvents(n).find(e=>e.stroke===event.stroke&&e.distance===event.distance)||
      trialEvents(n).find(e=>e.stroke===event.stroke)
    course(n)
    pick(trialKey(n,next))
  }
  return <>
    <div className="hw-course">
      <label>Gren<select value={key} onChange={e=>pick(e.target.value)}>
        {events.map(e=>{
          const k=trialKey(pool,e)
          return <option key={k} value={k}>{eventLabel(e)}{recordsFor(book,k).best?' ★':''}</option>
        })}
      </select></label>
      <div>Bassäng<div className="hw-tabs">{[25,50].map(n=>
        <button key={n} type="button" aria-pressed={pool===n} onClick={()=>select(n)}>{n} m</button>)}</div></div>
    </div>
    {!data?<p role="status">Hämtar delade spel-PB…</p>:data.error?<button type="button" onClick={refresh}>{data.error} Försök igen</button>:<>
      <div className="hw-versus">
        <div><small>Ditt PB</small><strong>{kmTime(best?.total)}</strong></div>
        <span>{gap===null?'VS':gap===0?'Lika!':hundredths(gap)+' s '+(gap>0?'efter':'före')}</span>
        <div><small>{person.nickname}</small><strong>{kmTime(peer?.total)}</strong></div>
      </div>
      {peer?.total?<button type="button" className="sc-primary" onClick={()=>go('trial',{pool,event,opponent:person.id})}>
        Simma mot {person.nickname} i 3D →</button>:<p>Ingen delad tid i den här grenen ännu.</p>}
      {peer&&(!person.otherGroup||person.together)&&<ChallengeButton {...{box,event,pool,best,club}} person={peer}
        back={box.data?.items.some(i=>i.result&&i.incoming&&i.peer===person.id&&trialKey(i.pool,i)===key)}
        open={()=>go('trial',{panel:'challenges',duel:box.pending(peer.id,event,pool)?.id})}/>}
      {!peer&&box.data&&!box.data.sharing&&<button type="button" onClick={club}>Dela spel-PB i Klubbrummet →</button>}
      {!best&&<button type="button" onClick={()=>go('trial',{event,pool})}>Sätt ditt första PB →</button>}
    </>}
  </>
}

function Friend({person,friends,player,levels,box,go,club,save,localBook}){
  const {team,teams,toggle,show,sending,wave,cooldown}=friends
  const [book,setBook]=useState(null)
  const [failed,fail]=useState(false)
  const [attempt,retry]=useState(0)
  const [compare,choose]=useState(false)
  const selected=teams[team].some(p=>p.id===person.id)
  const move=teams[1-team].some(p=>p.id===person.id)
  const invite=friends.items.find(i=>i.peer===person.id&&i.incoming&&!i.result)
  const api=useRef(save)
  useEffect(()=>{
    if(!person.duels)return
    let current=true
    const read=async()=>{
      try{
        const data=api.current?(await api.current({action:'trial-open'})).book:
          {tests:localBook?.tests,km:localBook?.tourBook}
        if(!data)throw new Error()
        if(current)setBook(data)
      }catch{if(current)fail(true)}
    }
    read()
    return ()=>{current=false}
  },[person.duels,attempt])
  function prepare(item,other){
    go('trial',{pool:item.pool,event:item,invitation:{id:item.id,person:{...other,total:item.total}}})
  }
  return <>
    <div className="hw-profile">{face(person)}<div>
      <small>{person.otherGroup&&person.otherGroup+' · '}{stage(person,levels)}</small><h3>{person.nickname}</h3>
      {person.wave?<b>Vinkar till dig 👋</b>:person.here?<b><i className="hw-here"/> Här nu</b>:null}
      <button type="button" className="hw-find" onClick={()=>friends.find(person.id)}>Hitta på kartan ↗</button>
    </div></div>
    <div className="hw-tabs">
      {(!person.otherGroup||person.together)&&<button type="button" disabled={sending||!!cooldown} onClick={()=>wave(person)}>
        {!cooldown?'👋 Vinka':cooldown===person.id?'Vinkat ✓':'Vänta lite'}
      </button>}
      <button type="button" aria-pressed={selected} onClick={()=>{
        if(selected||teams[team].length<3)toggle(person.id)
        show('team')
      }}>{selected?'Ta bort ur':teams[team].length===3?'Visa':move?'Flytta till':'+ Lägg till i'} övningslag {letters[team]}</button>
    </div>
    <HangoutLink friends={friends} person={person.id}/>
    {!person.duels?<p>{person.nickname} delar inga spel-PB. Ni kan fortfarande simma lagkapp tillsammans.</p>:
      failed?<button type="button" onClick={()=>{fail(false);retry(n=>n+1)}}>Kunde inte läsa dina tider. Försök igen</button>:
      !book?<p role="status">Hämtar dina tider…</p>:
      invite&&!compare&&box.data.people[invite.peer]?<>
        {box.error&&<p role="alert">{box.error}</p>}
        <ChallengeCard key={invite.id} item={invite} box={box} book={book} prepare={prepare} highlight/>
        <button type="button" onClick={()=>choose(true)}>Välj en annan gren</button>
      </>:<Duel {...{person,player,book,box,save,go,club}}/>}
  </>
}

export function FriendPanel(props){
  const {friends,player,save,box,go,levels}=props
  const {panel,show,people,error,joined,reload,status}=friends
  const dialog=useRef(null)
  const person=people.find(p=>p.id===panel)
  useLayoutEffect(()=>{
    const node=dialog.current
    node.showModal()
    return ()=>node.close()
  },[])
  useLayoutEffect(()=>{dialog.current.scrollTop=0},[panel])
  const club=()=>go('club',{sharing:true})
  const title=panel==='hangout'?'Simhäng':panel==='team'?'Övningslag':panel==='group'?'Simmarkompisar':'Simmarkompis'
  return <dialog ref={dialog} className="hw-sheet" aria-label={title} onCancel={e=>{e.preventDefault();show(null)}}
    onClick={e=>{if(e.target===dialog.current)show(null)}}>
    <div>
      <header>
        <button type="button" aria-label="Alla simmarkompisar" onClick={()=>show('group')}>{panel!=='group'?'← ':''}{save?'Kompisar':'Exempelgrupp'}</button>
        <button type="button" aria-label="Stäng och visa kartan" onClick={()=>show(null)}>✕</button>
      </header>
      {status&&<p role="status">{status}</p>}
      {error?<><p role="alert">{error}</p><button type="button" onClick={reload}>Försök igen</button></>:
        joined==null?<p role="status">Hämtar gruppen…</p>:
        !joined?<><h3>Simma med kompisar</h3><p>Gå med i Klubbrummet för att se din träningsgrupp på kartan, vinka och bilda lag.</p>
          <button type="button" className="sc-primary" onClick={club}>Till Klubbrummet →</button></>:
        panel==='hangout'?<Hangout key={friends.hangout?.sessionId||friends.hangout?.peer} {...props}/>:
        person?<Friend key={person.id} person={person} {...props} club={club}/>:<>
          <div className="hw-title"><h3>{title}</h3>
            <button type="button" onClick={()=>show(panel==='team'?'group':'team')}>{panel==='team'?'Kompisar':'Övningslag'} →</button>
          </div>
          {panel==='team'?<Team {...{friends,player,save}} relay={props.relay}/>:<>
            {panel!=='group'&&<p>Kompisen är inte kvar i gruppen.</p>}
            <Group {...{friends,levels}} demo={box.demo}/>
            {save&&<button type="button" onClick={club}>Min synlighet i klubben →</button>}
          </>}
        </>}
    </div>
  </dialog>
}
