import React,{useEffect,useId,useRef,useState} from 'react'
import { chatLimit,chatTargets,chatTextError,contextTurns,memoryFields } from '../shared/legends-chat.js'
import { curious,describeFact,memoryProposal,nextCuriosity } from '../shared/legends-curiosity.js'
import { careerTopic } from '../shared/legends-career-questions.js'
import { Memory,MemoryOffer } from './legends-memory.jsx'
import { favoriteFields,suggestedFavorite } from '../shared/legends-favorites.js'
import RoomFavorites from './legends-favorites.jsx'
import './legends-live-chat.css'

const welcome={
  coach:'Vad vill du klura på i spelet? Vi kan till exempel lägga upp ditt nästa lopp.',
  avatar:'Jag röstar på en snabb start. Eller ett riktigt dåligt simskämt!',
}
const starters={both:'Hur skulle ni lägga upp mitt nästa lopp?',coach:'Vad ska jag öva på i spelet och varför?',avatar:'Dra ditt bästa simskämt!'}

// Store only the day of the last greeting. Memory and social data never
// live in browser storage, even when two swimmers share the same device.
function dailyQuestion(book,gameId){
  const key='swim-legends-curious-'+gameId
  const field=nextCuriosity(book.facts)
  if(!field)return
  try{
    if(localStorage.getItem(key)===book.today)return
    localStorage.setItem(key,book.today)
  }catch{return}
  return field
}

export default function LiveChat({ask,model,nickname,gameId,Lines}){
  const [target,setTarget]=useState('avatar')
  const [editing,edit]=useState(false)
  const [book,setBook]=useState(null)
  const [answering,questionFor]=useState(null)
  const [skipped,skip]=useState([])
  const [proposal,offer]=useState(null)
  const [newFavorite,suggest]=useState(null)
  const [busy,wait]=useState(true)
  const [draft,setDraft]=useState('')
  const [turns,setTurns]=useState([])
  const [pending,setPending]=useState('')
  const [error,setError]=useState('')
  const active=useRef(null)
  const request=useRef(ask)
  const input=useRef(null)
  const log=useRef(null)
  const note=useId()
  const seq=useRef(0)
  async function load(open=false,initial=false){
    if(active.current)return
    const controller=new AbortController()
    active.current=controller
    wait(true)
    setError('')
    try{
      const data=await request.current({action:'avatar-memory',mode:'book'},controller.signal)
      if(controller.signal.aborted)return
      if(!data?.revision||!data.facts||!data.friends||!data.lessons)throw new Error()
      setBook(data)
      if(initial)questionFor(dailyQuestion(data,gameId))
      if(open){suggest(null);edit(true)}
    }catch(e){
      if(!controller.signal.aborted)setError(e.message||'Kunde inte läsa minnet.')
    }finally{
      if(active.current===controller){active.current=null;wait(false)}
    }
  }
  useEffect(()=>{
    load(false,true)
    return ()=>{active.current?.abort();active.current=null}
  },[])
  useEffect(()=>{
    const box=log.current
    if(box)box.scrollTop=box.scrollHeight
  },[turns,pending,answering,editing])
  function stop(clear){
    active.current?.abort()
    active.current=null
    if(clear){setTurns([]);questionFor(null);offer(null);suggest(null)}
    setError('')
    setDraft(clear?'':pending)
    setPending('')
  }
  function append(turn){
    const id=++seq.current
    setTurns(prev=>[...prev.slice(1-contextTurns),{id,...turn}])
  }
  function say(avatar,question){
    append({target:'avatar',question,reply:{avatar},local:true})
  }
  async function save(facts){
    if(active.current)return
    const controller=new AbortController()
    active.current=controller
    wait(true)
    setError('')
    try{
      const data=await ask({action:'avatar-memory',mode:'save',revision:book.revision,facts},controller.signal)
      if(controller.signal.aborted)return
      if(!data?.facts||!data.revision)throw new Error()
      const key=proposal?.key||Object.keys(data.facts).find(k=>book.facts[k]!==data.facts[k])
      const value=favoriteFields.includes(key)&&suggestedFavorite(key,data.facts[key])
      suggest(value&&value!==book.favorites?.values[key]?{key,value}:null)
      setBook({...book,...data})
      setTurns([])
      setDraft('')
      questionFor(null)
      setTarget('avatar')
      say(key?'Det kommer jag ihåg! '+describeFact(key,data.facts[key]):'Klart! Jag har glömt det du tog bort.',proposal?.text)
      offer(null)
      edit(false)
    }catch(e){
      if(controller.signal.aborted)return
      if(e.status===409||e.status===403){setBook(null);edit(false);offer(null);questionFor(null);setTurns([])}
      setError(e.message||'Kunde inte spara minnet.')
    }finally{
      if(active.current===controller){active.current=null;wait(false)}
    }
  }
  async function send(event){
    event.preventDefault()
    if(active.current||proposal||!book)return
    const question=draft.trim()
    const warning=chatTextError(question)
    if(warning){setError(warning);return}
    const topic=careerTopic(question)
    const suggestion=target!=='coach'&&memoryProposal(question,topic?null:answering,book.friends)
    if(!suggestion&&!topic&&target!=='coach'&&!question.includes('?')){
      if(answering==='swimmer'||/^(?:jag heter|kalla mig|mitt namn är)\s/iu.test(question)){
        setError('Skriv bara ett förnamn eller smeknamn på högst 20 bokstäver. Du kan också hoppa över frågan.')
        return
      }
      if(answering==='firstStroke'||/^mitt första favoritsimsätt (?:var|är)\s/iu.test(question)){
        setError('Skriv bara simsättet, till exempel bröstsim, eller hoppa över frågan.')
        return
      }
    }
    suggest(null)
    setError('')
    setDraft('')
    questionFor(null)
    if(suggestion){
      if(book.facts[suggestion.key]===suggestion.value){
        const value=suggestedFavorite(suggestion.key,suggestion.value)
        if(value&&value!==book.favorites?.values[suggestion.key])suggest({key:suggestion.key,value})
        say('Det minns jag! '+describeFact(suggestion.key,suggestion.value),question)
      }
      else offer({...suggestion,text:question})
      return
    }
    const controller=new AbortController()
    active.current=controller
    setPending(question)
    // Keep local replies, nicknames and unconfirmed edits out of AI history.
    const history=turns.filter(turn=>!turn.local).map(({target,question,reply})=>({target,question,reply}))
    try{
      const data=await ask({target,question,history},controller.signal)
      if(controller.signal.aborted)return
      if(!data?.reply)throw new Error()
      append({target,question,reply:data.reply,local:data.local})
      if(data.curious&&Object.hasOwn(curious,data.curious))questionFor(data.curious)
      else if(data.local&&data.reply.avatar&&['teams','races'].includes(topic)&&!book.facts.dream&&!skipped.includes('dream')){
        questionFor('dream')
        skip(prev=>[...prev,'dream'])
      }
    }catch(e){
      if(controller.signal.aborted)return
      setError(e.status?e.message:'Kunde inte hämta svaret. Prova igen.')
      setDraft(question)
    }finally{
      if(active.current===controller){active.current=null;setPending('')}
    }
  }
  function updated(favorites){
    setBook(prev=>({...prev,favorites}))
  }
  if(editing)return <div className="sl-live"><Memory book={book} busy={busy} error={error} save={save} saveFavorites={ask} updated={updated}
    close={()=>{edit(false);setError('')}}/></div>
  const greeting=target==='both'?welcome:{[target]:welcome[target]}
  const next=book&&nextCuriosity(book.facts,skipped)
  const friend=book?.friends.find(f=>!f.ambiguous)
  const prompt=target!=='coach'&&friend?'Vad vet du om '+friend.name+'?':starters[target]
  const locked=busy||!!pending||!!proposal
  return <section className="sl-live" aria-label="Fri chatt med AI">
    <div className="sl-live-recipients" role="group" aria-label="Vem ska svara?">
      {Object.entries(chatTargets).map(([id,name])=><button type="button" key={id} disabled={locked}
        aria-pressed={target===id} onClick={()=>{setTarget(id);if(id==='coach')questionFor(null)}}>{name}</button>)}
    </div>
    <div className="sl-memory-tools">
      <button type="button" className="sl-memory-link" disabled={locked} onClick={()=>load(true)}>
        Mitt minne <span>→</span>
      </button>
      {next&&!answering&&target!=='coach'&&<button type="button" disabled={locked} onClick={()=>{
        questionFor(next);input.current.focus()
      }}>Fråga mig något</button>}
    </div>
    <div className="sl-live-log" ref={log} role="log" aria-label="Samtalet" tabIndex={0}>
      {!book&&busy&&<p role="status">Hämtar minnen…</p>}
      {book&&!turns.length&&!pending&&!answering&&!proposal&&<Lines pair={greeting} model={model} nickname={nickname}/>}
      {turns.map(turn=><div key={turn.id}>
        {turn.question&&<div className="sl-live-question"><b>Du</b>{turn.question}</div>}
        <Lines pair={turn.reply} model={model} nickname={nickname}/>
        {turn.local&&<small>Spelsvar · inga AI-tokens</small>}
      </div>)}
      {answering&&!proposal&&<>
        {!turns.at(-1)?.reply?.avatar?.endsWith(curious[answering])&&<Lines pair={{avatar:curious[answering]}} model={model} nickname={nickname}/>}
        <button type="button" disabled={busy} onClick={()=>{
          skip(prev=>[...new Set([...prev,answering])]);questionFor(null)
        }}>Hoppa över</button>
      </>}
      {book&&!turns.length&&!pending&&!proposal&&<button type="button" className="sl-live-prompt" onClick={()=>{
        questionFor(null);setDraft(prompt);setError('');input.current.focus()
      }}>{prompt} <span aria-hidden="true">↘</span></button>}
      {proposal&&<Lines pair={{avatar:'Ska jag komma ihåg det här till nästa gång?'}} model={model} nickname={nickname}/>}
      {pending&&<>
        <div className="sl-live-question"><b>Du</b>{pending}</div>
        <div className="sl-live-wait">{chatTargets[target]} skriver<span aria-hidden="true"><i/><i/><i/></span></div>
      </>}
    </div>
    {newFavorite&&book?.favorites&&target==='avatar'&&<RoomFavorites settings={book.favorites}
      suggestion={newFavorite} dismiss={()=>suggest(null)} save={ask} updated={updated} disabled={locked}/>}
    {!turns.length&&!proposal&&target==='avatar'&&book&&<div className="sl-chat-ideas" aria-label="Fråga om minnen">
      {['Vilket lag tillhör du?','Vad är ditt PB?','Vad är mitt PB?','Hur gick senaste tävlingen?'].map(q=>
        <button key={q} type="button" disabled={locked} onClick={()=>{questionFor(null);setDraft(q);input.current.focus()}}>{q}</button>)}
    </div>}
    {proposal?<MemoryOffer proposal={proposal} previous={book.facts[proposal.key]} busy={busy}
      onCancel={()=>{offer(null);setError('');say('Okej, jag sparar det inte.',proposal.text)}}
      onSave={value=>save({...book.facts,[proposal.key]:value})}/>:<>
      <form onSubmit={send} className="sl-live-form">
        <textarea ref={input} value={draft} aria-label="Ditt meddelande" aria-describedby={note} rows={2}
          placeholder={pending?'Väntar på svar…':answering?'T.ex. '+memoryFields[answering].example:'Skriv till '+(target==='both'?'båda':chatTargets[target].toLowerCase())+'…'}
          maxLength={chatLimit} readOnly={!!pending||busy||!book} autoComplete="off" enterKeyHint="send"
          onChange={e=>{setDraft(e.target.value);setError('')}}
          onKeyDown={e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.nativeEvent.isComposing)send(e)}}/>
        {pending?<button key="stop" type="button" onClick={()=>stop(false)}>Avbryt</button>:
          <button key="send" type="submit" disabled={!draft.trim()||busy||!book}>Skicka</button>}
      </form>
      <div className="sl-live-meta">
        <span>{draft.length} / {chatLimit}</span>
        {(turns.length>0||pending||draft)&&<button type="button" disabled={busy} onClick={()=>stop(true)}>Rensa samtalet</button>}
      </div>
    </>}
    {error&&<div className="sl-live-error" role="alert">{error}
      {!book&&<button type="button" onClick={()=>load()}>Hämta igen</button>}</div>}
    <p id={note}>Skriv ”Din favoritmat är tacos” och välj <b>Kom ihåg</b>. Undvik privata uppgifter. AI kan ha fel.</p>
    <details className="sl-live-info">
      <summary>Vad sparas och vad får OpenAI?</summary>
      Spelsvar om lag, PB, tävlingar och våra möten stannar i Simkoll. Vid AI-svar får OpenAI din fråga, upp till fyra tidigare AI-utbyten och spelmål.
      När avataren svarar med AI ingår även sparade avatarfakta och tekniktips utan kompisnamn.
      Samtalet rensas när du stänger eller byter till snabbsvar. Det du har sparat finns under Mitt minne.
    </details>
  </section>
}
