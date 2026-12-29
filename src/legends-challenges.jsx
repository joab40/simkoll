import React,{useState} from 'react'
import { eventLabel,kmTime } from '../shared/legends-km-engine.js'
import { recordsFor,trialKey } from '../shared/legends-trials.js'
import { hundredths } from '../shared/legends-trial-analysis.js'
import { Illustration } from './legends-illustration.jsx'
import './legends-challenges.css'

const when=value=>new Date(value).toLocaleString('sv-SE',{timeZone:'Europe/Stockholm',day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'})

function ChallengeError({box}){
  return box.error?<div className="sc-error" role="alert">{box.error}
    <button type="button" disabled={box.busy} onClick={box.load}>Uppdatera utmaningar</button></div>:null
}

export function ChallengeButton({box,person,event,pool,best,back=false,club,open,locked=false}){
  const pending=box.pending(person.id,event,pool)
  const {busy,data}=box
  if(!data&&!box.error)return null
  return <div className="dc-send">
    <ChallengeError box={box}/>
    {data&&(!data.sharing||data.betaOnly&&!person.together?<><span>För att skicka ditt PB behöver du dela speltider i Klubbrummet.</span>
      <button type="button" disabled={locked} onClick={club}>Min synlighet →</button></>:
      pending?<><span role="status">{pending.incoming?'Du har redan fått en utmaning i grenen.':
        (box.demo?'Testskickad':'Skickad')+' till '+person.nickname+' · '+kmTime(pending.total)+' ✓'}</span>
        <button type="button" disabled={locked} onClick={open}>Visa utmaningar →</button></>:
      !best?<span>Sätt ett eget PB i grenen för att kunna skicka en utmaning.</span>:
      <><span>{person.nickname} får sju dagar att möta din avatar. Ditt PB ligger fast under tiden.</span>
        <button type="button" disabled={locked||busy} onClick={()=>box.send(person,event,pool,best.total)}>
          {back?'Utmana tillbaka':'Utmana '+person.nickname} · {kmTime(best.total)} <span aria-hidden="true">↗</span>
        </button></>)}
  </div>
}

export function ChallengeCard({item,box,book,prepare,highlight}){
  const [confirm,setConfirm]=useState(false)
  const person=box.data.people[item.peer]
  const {incoming,result,pool,total,unread}=item
  const best=recordsFor(book,trialKey(pool,item)).best
  const mine=incoming?result:total
  const other=incoming?total:result
  const diff=mine-other
  const open=box.pending(item.peer,item,pool)
  const status=result?'Avgjord':incoming?unread?'Ny utmaning':'Sparad till senare':'Skickad'
  return <article className="dc-ticket" data-new={unread||highlight} data-finished={!!result}>
    <div className="dc-head">
      <span>{unread&&<i aria-hidden="true"/>}{status}</span>
      <small>{result?when(item.date):'Till '+when(item.expires)}</small>
    </div>
    <div className="dc-pair">
      <Illustration model={person.model} view="face"/>
      <div><h3>{result?'Du och '+person.nickname:incoming?person.nickname+' utmanar dig!':'Till '+person.nickname}</h3>
        <p>{eventLabel(item)} · {pool} m bassäng</p></div>
      {!result&&<div className="dc-time"><small>{incoming?'Tid att slå':'Ditt spel-PB'}</small><strong>{kmTime(total)}</strong></div>}
    </div>
    {result?<div className="dc-times"><span>Du <b>{kmTime(mine)}</b></span>
      <strong>{diff===0?'Oavgjort':hundredths(diff)+' s '+(diff<0?'före':'efter')}</strong>
      <span>{person.nickname} <b>{kmTime(other)}</b></span></div>:
      incoming?<p>{best?'Ditt PB är '+kmTime(best.total)+'.':'Du kan sätta ditt första PB här.'} När du går i mål ser ni båda sluttiden.</p>:
        <p>Väntar på kompisens lopp. Din avatar simmar även när du är offline.</p>}
    <div className="dc-actions">
      {incoming&&!result&&(confirm?<><span>Avstå från duellen?</span>
        <button type="button" disabled={box.busy} onClick={()=>setConfirm(false)}>Ångra</button>
        <button type="button" disabled={box.busy} onClick={()=>box.respond(item,true)}>Ja, avstå</button></>:<>
        <button type="button" className="sc-primary" disabled={box.busy} onClick={()=>prepare(item,person)}>Simma nu →</button>
        {unread&&<button type="button" disabled={box.busy} onClick={()=>box.respond(item)}>Senare</button>}
        <button type="button" className="sc-quiet" disabled={box.busy} onClick={()=>setConfirm(true)}>Avstå</button>
      </>)}
      {!!result&&<>
        {open?<span>{open.incoming?'Ny duell i inkorgen':'Ny utmaning skickad ✓'}</span>:best&&
          <button type="button" disabled={box.busy} onClick={()=>box.send(person,item,pool,best.total)}>
            {incoming?'Utmana tillbaka':'Utmana igen'} · {kmTime(best.total)} ↗</button>}
        {unread&&<button type="button" disabled={box.busy} onClick={()=>box.respond(item)}>Markera som läst</button>}
      </>}
    </div>
  </article>
}

export default function ChallengeBoard({box,book,club,create,prepare,target}){
  const {data,busy,demo}=box
  const [tab,change]=useState(null)
  const [limit,more]=useState(6)
  const tabs=['Mottagna','Skickade','Avgjorda']
  const groups=[[],[],[]]
  for(const item of data?.items||[])groups[item.result?2:item.incoming?0:1].push(item)
  for(const group of groups)group.sort((a,b)=>Number(b.id===target)-Number(a.id===target)||
    Number(b.unread)-Number(a.unread)||String(b.date).localeCompare(String(a.date)))
  const found=groups.findIndex(list=>list.some(i=>i.id===target))
  const selected=tab??(found>=0?found:groups[0].length?0:groups[2].some(i=>i.unread)?2:groups[1].length?1:groups[2].length?2:0)
  const list=groups[selected]
  return <div className="dc-board">
    <div className="dc-banner">
      <div><span className="pb-eyebrow">{demo?'Tränartest · Inga notiser skickas':'Kompisdueller · 3D'}</span>
        <h3>Vem tar bana 5?</h3>
        <p>Skicka ditt spel-PB till en kompis. Ni behöver aldrig vara online samtidigt.</p></div>
      {data?.sharing&&<button type="button" className="sc-primary" disabled={busy} onClick={create}>Ny utmaning <span aria-hidden="true">＋</span></button>}
    </div>
    <ChallengeError box={box}/>
    {!data&&!box.error&&<p role="status">Hämtar utmaningar…</p>}
    {data&&!data.sharing&&<div className="pb-empty"><h3>Simma med din grupp</h3>
      <p>{data.joined?'Aktivera delning av spel-PB under Min synlighet i klubben.':'Gå med i Klubbrummet och dela dina spel-PB för att skicka och få utmaningar.'}</p>
      <button type="button" onClick={club}>Till Klubbrummet →</button></div>}
    {data?.sharing&&<>
      <div className="dc-tabs" role="group" aria-label="Visa utmaningar">{tabs.map((label,i)=>
        <button type="button" aria-pressed={i===selected} key={label} onClick={()=>{change(i);more(6)}}>
          {label} <b data-new={groups[i].some(it=>it.unread)}>{groups[i].length}</b></button>)}</div>
      {target&&found<0&&<p role="status">Duellen är inte längre tillgänglig.</p>}
      <div className="dc-grid">{list.slice(0,limit).map(item=>
        <ChallengeCard key={item.id} {...{item,box,book,prepare}} highlight={item.id===target}/>)}</div>
      {!list.length&&<div className="pb-empty"><h3>{['Inga väntande utmaningar','Inga skickade utmaningar','Inga avgjorda dueller än'][selected]}</h3>
        <p>{['Nya utmaningar finns här i sju dagar.','Välj en gren där du har ett spel-PB och en kompis i gruppen.','Här kan ni jämföra tider och utmana varandra igen i 30 dagar.'][selected]}</p></div>}
      {list.length>limit&&<button type="button" onClick={()=>more(limit+6)}>Visa fler</button>}
      {!demo&&<div className="dc-foot">
        {data.betaOnly?<span>Utmaningar i betagruppen syns här i spelet.</span>:<label><input type="checkbox" checked={!!data.push} disabled={busy} onChange={e=>box.push(e.target.checked)}/>
          <span>Push för nya dueller och resultat<small>Aktivera även privata meddelanden under Simkolls pushnotiser på din enhet.</small></span></label>}
        <button type="button" onClick={box.load} disabled={busy}>Uppdatera ↻</button>
      </div>}
    </>}
  </div>
}
