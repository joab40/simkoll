import React,{useEffect,useId,useRef,useState} from 'react'
import { chatLimit,chatTargets,chatTextError,contextTurns,memoryFields,memoryLimit,memoryError,memoryFacts } from '../shared/legends-chat.js'
import './legends-live-chat.css'

const welcome={
  coach:'Vad vill du klura på i spelet? Vi kan till exempel lägga upp ditt nästa lopp.',
  avatar:'Jag röstar på en snabb start. Eller ett riktigt dåligt simskämt!',
}
const starters={both:'Hur skulle ni lägga upp mitt nästa lopp?',coach:'Vad ska jag öva på i spelet och varför?',avatar:'Dra ditt bästa simskämt!'}

function Memory({ask,close,saved}){
  const [values,edit]=useState(null)
  const [revision,setRevision]=useState(null)
  const [busy,wait]=useState(false)
  const [error,fail]=useState('')
  const [forget,confirm]=useState(false)
  const active=useRef(null)
  const send=useRef(ask)
  useEffect(()=>{
    const request=new AbortController()
    active.current=request
    send.current({action:'avatar-memory',mode:'load'},request.signal).then(result=>{
      if(request.signal.aborted)return
      if(!result?.revision||!result.facts)throw new Error()
      setRevision(result.revision)
      edit(result.facts)
    }).catch(e=>{if(!request.signal.aborted)fail(e.message||'Kunde inte läsa minnet.')})
    return ()=>active.current?.abort()
  },[])
  async function save(){
    const next=forget?{}:values
    const warning=memoryError(next)
    if(warning){fail(warning);return}
    const request=new AbortController()
    active.current=request
    wait(true)
    fail('')
    try{
      const data=await send.current({action:'avatar-memory',mode:'save',revision,facts:memoryFacts(next)},request.signal)
      if(!data?.facts)throw new Error()
      if(!request.signal.aborted)saved(data.facts)
    }catch(e){if(!request.signal.aborted){wait(false);fail(e.message||'Kunde inte spara minnet.')}}
  }
  return <section className="sl-memory" aria-label="Avatarens minne">
    <div><h3>Avatarens minne</h3><button type="button" disabled={busy} onClick={close}>Till chatten</button></div>
    {!values?!error&&<p role="status">Hämtar minnen…</p>:<>
      <p>Hitta på saker om din avatar. Undvik namn och privata uppgifter. När avataren svarar i chatten får OpenAI även de här minnena.</p>
      {Object.entries(memoryFields).map(([key,{label,example}])=><label key={key}>{label}
        <input value={values[key]||''} maxLength={memoryLimit} disabled={busy} placeholder={example} autoComplete="off"
          onChange={e=>{edit({...values,[key]:e.target.value});confirm(false);fail('')}}/>
      </label>)}
      <p>Töm ett fält för att glömma det. När du sparar börjar ett nytt samtal.</p>
      {forget?<div><button type="button" onClick={()=>confirm(false)} disabled={busy}>Avbryt</button>
        <button type="button" className="sl-memory-save" onClick={save} disabled={busy}>Ja, glöm allt</button></div>:
        <div><button type="button" disabled={busy} onClick={()=>confirm(true)}>Glöm allt</button>
          <button type="button" className="sl-memory-save" onClick={save} disabled={busy}>{busy?'Sparar…':'Spara minnen'}</button></div>}
    </>}
    {error&&<p role="alert" className="sl-live-error">{error}</p>}
  </section>
}

export default function LiveChat({ask,model,nickname,Lines}){
  const [target,setTarget]=useState('both')
  const [editing,edit]=useState(false)
  const [learned,remember]=useState(null)
  const [draft,setDraft]=useState('')
  const [turns,setTurns]=useState([])
  const [pending,setPending]=useState('')
  const [error,setError]=useState('')
  const active=useRef(null)
  const input=useRef(null)
  const log=useRef(null)
  const note=useId()
  const seq=useRef(0)
  useEffect(()=>()=>active.current?.abort(),[])
  useEffect(()=>{
    const box=log.current
    if(box)box.scrollTop=box.scrollHeight
  },[turns,pending])
  function stop(clear){
    active.current?.abort()
    active.current=null
    if(clear){setTurns([]);remember(null)}
    setError('')
    setDraft(clear?'':pending)
    setPending('')
  }
  async function send(event){
    event.preventDefault()
    if(active.current)return
    const question=draft.trim()
    const warning=chatTextError(question)
    if(warning){setError(warning);return}
    const request=new AbortController()
    active.current=request
    setError('')
    setPending(question)
    setDraft('')
    const history=turns.slice(-contextTurns).map(({target,question,reply})=>({target,question,reply}))
    try{
      const data=await ask({target,question,history},request.signal)
      if(request.signal.aborted)return
      if(!data?.reply)throw new Error()
      const turn={id:++seq.current,target,question,reply:data.reply}
      setTurns(prev=>[...prev.slice(1-contextTurns),turn])
    }catch(e){
      if(request.signal.aborted)return
      setError(e.status?e.message:'Kunde inte hämta svaret. Prova igen.')
      setDraft(question)
    }finally{
      if(active.current===request){
        active.current=null
        setPending('')
      }
    }
  }
  if(editing)return <div className="sl-live"><Memory ask={ask} close={()=>edit(false)} saved={facts=>{
    stop(true)
    remember(facts)
    setTarget('avatar')
    edit(false)
  }}/></div>
  const greeting=target==='both'?welcome:{[target]:welcome[target]}
  let prompt=starters[target]
  if(learned&&target==='avatar'){
    const [key]=Object.keys(learned)
    greeting.avatar=key?'Det kommer jag ihåg! '+memoryFields[key].label+' – '+learned[key]:'Nu är mitt minne tomt. Vi kan hitta på något nytt!'
    if(key)prompt='Vad minns du om dig själv?'
  }
  return <section className="sl-live" aria-label="Fri chatt med AI">
    <div className="sl-live-recipients" role="group" aria-label="Vem ska svara?">
      {Object.entries(chatTargets).map(([id,name])=><button type="button" key={id} disabled={!!pending}
        aria-pressed={target===id} onClick={()=>setTarget(id)}>{name}</button>)}
    </div>
    <button type="button" className="sl-memory-link" disabled={!!pending} onClick={()=>edit(true)}>
      <span>Avatarens minne</span> Lär mig något →
    </button>
    <div className="sl-live-log" ref={log} role="log" aria-label="Samtalet" tabIndex={0}>
      {!turns.length&&!pending&&<>
        <Lines pair={greeting} model={model} nickname={nickname}/>
        <button type="button" className="sl-live-prompt" onClick={()=>{setDraft(prompt);setError('');input.current.focus()}}>
          {prompt} <span aria-hidden="true">↘</span>
        </button>
      </>}
      {turns.map(turn=><div key={turn.id}>
        <div className="sl-live-question"><b>Du</b>{turn.question}</div>
        <Lines pair={turn.reply} model={model} nickname={nickname}/>
      </div>)}
      {pending&&<>
        <div className="sl-live-question"><b>Du</b>{pending}</div>
        <div className="sl-live-wait">{chatTargets[target]} skriver<span aria-hidden="true"><i/><i/><i/></span></div>
      </>}
    </div>
    <form onSubmit={send} className="sl-live-form">
      <textarea ref={input} value={draft} aria-label="Ditt meddelande" aria-describedby={note} rows={2}
        placeholder={pending?'Väntar på svar…':'Skriv till '+(target==='both'?'båda':chatTargets[target].toLowerCase())+'…'}
        maxLength={chatLimit} readOnly={!!pending} autoComplete="off" enterKeyHint="send"
        onChange={e=>{setDraft(e.target.value);setError('')}}
        onKeyDown={e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.nativeEvent.isComposing)send(e)}}/>
      {pending?<button key="stop" type="button" onClick={()=>stop(false)}>Avbryt</button>:
        <button key="send" type="submit" disabled={!draft.trim()}>Skicka</button>}
    </form>
    {error&&<div className="sl-live-error" role="alert">{error}</div>}
    <div className="sl-live-meta">
      <span>{draft.length} / {chatLimit}</span>
      {(turns.length>0||pending||draft)&&<button type="button" onClick={()=>stop(true)}>Rensa samtalet</button>}
    </div>
    <p id={note}>OpenAI får din fråga, upp till fyra tidigare frågor med svar och kort information om spelet och ditt spelmål.
      När avataren svarar får OpenAI även sparade minnen. Undvik namn och hälsouppgifter. AI kan ha fel.
      Samtalet rensas när du stänger eller byter till snabbsvar. Sparade minnen finns kvar.</p>
  </section>
}
