import React,{useEffect,useState} from 'react'
import { formatTrainingTime } from '../shared/swim-times.js'
import { memoryFields,memoryLimit,memoryError,memoryFacts } from '../shared/legends-chat.js'
import { strokeName } from '../shared/legends-player.js'
import { cue } from './legends-cues.js'
import { likesText } from '../shared/legends-favorites.js'
import RoomFavorites from './legends-favorites.jsx'

function Career({tab,ask}){
  const [real,showReal]=useState(false)
  const topic=tab==='Lag'?'teams':tab==='Tävlingar'?'races':real?'real':'game'
  const [result,setResult]=useState(null)
  const [retry,refresh]=useState(0)
  useEffect(()=>{
    const controller=new AbortController()
    setResult(null)
    ask({action:'avatar-memory',mode:'career',topic},controller.signal).then(data=>{
      if(!Array.isArray(data?.[topic]))throw new Error('Öppna spelet igen.')
      if(!controller.signal.aborted)setResult({topic,rows:data[topic]})
    }).catch(error=>{
      if(!controller.signal.aborted)setResult({topic,error:error.message||'Kunde inte hämta minnena.'})
    })
    return ()=>controller.abort()
  },[topic,ask,retry])
  const rows=result?.topic===topic&&result.rows
  const help={
    teams:'Mina lag i Norrlandscupen och veckans lagkapp. Jag ser bara lagkamrater som syns för mig i spelet.',
    game:'Mina spelrekord från testlopp, KM och Sverigetouren.',
    real:'Dina registrerade tävlingsrekord från Simkoll. De visas bara för dig här och skickas inte till AI eller andra avatarer.',
    races:'Upp till 20 av mina senaste sparade tävlingslopp i KM, Sverigetouren och Norrlandscupen.',
  }
  return <>
    {tab==='PB'&&<div className="sl-pb-toggle" role="group" aria-label="Vems personbästa?">
      <button type="button" aria-pressed={!real} onClick={()=>showReal(false)}>Avatarens PB</button>
      <button type="button" aria-pressed={real} onClick={()=>showReal(true)}>Dina riktiga PB</button>
    </div>}
    <p>{help[topic]}</p>
    {result?.topic!==topic?<p role="status">Hämtar…</p>:result.error?<div>
      <p role="alert">{result.error}</p><button type="button" onClick={()=>refresh(n=>n+1)}>Försök igen</button>
    </div>:!rows.length?<p>{topic==='teams'?'Jag har inget synligt lag än. Vi kan bygga ett i Klubbrummet!':'Inga sparade tider här ännu.'}</p>:
      rows.map((row,i)=><article className="sl-memory-entry" key={i}>
        {topic==='teams'?<>
          <b>{row.name}</b><p>{row.source}</p>
          <p>{row.peers.length?'Jag och '+row.peers.join(', '):'Inga synliga lagkamrater.'}</p>
          {row.exchange&&<p>Växlingar · {row.exchange} s</p>}
          {!!row.records?.length&&<p>Lag-PB · {row.records.join(' · ')}</p>}
        </>:<>
          <b><span className="sl-pb-clock">{formatTrainingTime(row.total)}</span>{row.event}</b>
          <p>{row.pool} m-bassäng · {row.source}{row.date&&' · '+row.date}{row.simulated&&' · Simulerat'}</p>
          {row.team&&<p>{row.team} mot {row.opponent} · {row.result}{row.medal&&' · '+row.medal}</p>}
          {row.boost&&<p>{row.boost}</p>}
          {row.place>0&&<p>Placering {row.place}</p>}
        </>}
      </article>)}
  </>
}

export function Memory({book,close,save,busy,error,saveFavorites,updated}){
  const [values,edit]=useState(book.facts)
  const [forget,confirm]=useState(false)
  const [tab,select]=useState('Om mig')
  const changed=Object.keys(memoryFields).some(key=>(values[key]||'')!==(book.facts[key]||''))
  const warning=memoryError(values)
  return <section className="sl-memory" aria-label="Avatarens minne">
    <div><h3>Mitt minne</h3><button type="button" disabled={busy} onClick={close}>Till chatten</button></div>
    <div className="sl-memory-tabs" role="group" aria-label="Visa minnen">
      {['Om mig','Kompisar','Teknik','Lag','PB','Tävlingar'].map(id=><button type="button" key={id} disabled={busy}
        aria-pressed={tab===id} onClick={()=>select(id)}>{id}</button>)}
    </div>
    {['Lag','PB','Tävlingar'].includes(tab)&&<Career key={tab} tab={tab} ask={saveFavorites}/>}
    {tab==='Om mig'&&<>
      <p>Hitta på saker om din avatar. Använd ett smeknamn för dig själv och undvik andra personuppgifter. Du kan också lära mig saker direkt i chatten.</p>
      {Object.entries(memoryFields).map(([key,{label,example}])=><label key={key}>{label}
        <input value={values[key]||''} maxLength={memoryLimit} disabled={busy} placeholder={example} autoComplete="off"
          onChange={e=>{edit({...values,[key]:e.target.value});confirm(false)}}/>
      </label>)}
      <p>Ditt smeknamn och ditt första favoritsimsätt stannar i Simkoll. OpenAI får de andra fälten när avataren svarar med AI. Töm ett fält för att glömma det. När du sparar börjar ett nytt samtal.
        {book.favorites&&' Delade favoriter ändrar och tar du bort separat under Favoriter i Klubbrummet.'}</p>
      {warning&&<p role="alert">{warning}</p>}
      {forget?<div><button type="button" onClick={()=>confirm(false)} disabled={busy}>Avbryt</button>
        <button type="button" className="sl-memory-save" onClick={()=>save({})} disabled={busy}>Ja, glöm privata minnen</button></div>:
        <div><button type="button" disabled={busy||!Object.keys(book.facts).length} onClick={()=>confirm(true)}>Glöm privata minnen</button>
          <button type="button" className="sl-memory-save" onClick={()=>save(memoryFacts(values))} disabled={busy||!changed||!!warning}>{busy?'Sparar…':'Spara minnen'}</button></div>}
      {book.favorites&&<RoomFavorites settings={book.favorites} facts={book.facts} save={saveFavorites} updated={updated} disabled={busy||changed}/>}
    </>}
    {tab==='Kompisar'&&<>
      <p>Här ser du möten och tips så länge vi kan se varandra i spelet. Kompisarnas privata chattar och egna minnen visas aldrig.</p>
      {!book.friends.length&&<p>Jag har inga synliga spelminnen med en kompis än. Vi kan träffa någon i Klubbrummet!</p>}
      {book.friends.map((friend,index)=>{
        const tips=friend.ambiguous?[]:book.lessons.filter(l=>l.peer===friend.name).map(l=>cue(l.stroke,l.part)[0])
        if(friend.tip&&!tips.includes(friend.tip))tips.push(friend.tip)
        return <article className="sl-memory-entry" key={index}>
          <b>{friend.name}</b>
          {friend.likes&&<p>Jag minns att {friend.name} {likesText(friend.likes)}.</p>}
          {friend.sharedLikes&&<p>Jag berättade att jag {likesText(friend.sharedLikes)}.</p>}
          {friend.visits>0&&<p>{friend.visits} samtal i Klubbrummet</p>}
          {tips.length>0&&<p>Jag fick tips om {tips.join(', ').toLowerCase()}.</p>}
          {friend.shared&&<p>Jag visade {friend.shared.toLowerCase()}.</p>}
          {friend.topic&&<p>Vi övade på {friend.topic} tillsammans.</p>}
          {!!friend.meetings&&<p>Simhäng · {friend.meetings} {friend.meetings===1?'möte':'möten'}{friend.gesture?' · Vi kan varandras segergest!':''}</p>}
          {friend.ambiguous&&<p>Det finns flera avatarer med samma namn.</p>}
        </article>
      })}
    </>}
    {tab==='Teknik'&&<>
      <p>Jag minns knepen även när bonuspassen är slut. Du kan följa varje pass under Min dag.</p>
      {!book.lessons.length&&<p>Mitt första tekniktips från en klubbkompis hamnar här.</p>}
      {book.lessons.map(({stroke,part,peer,remaining})=>{
        const [name,,steps]=cue(stroke,part)
        return <article className="sl-memory-entry" key={stroke+part}>
          <b>{name} · {strokeName(stroke)}</b>
          <p>Tips från {peer||'en klubbkompis'} · {steps.join(' → ')}</p>
          <p>{remaining?remaining+' bonuspass kvar · +10 % Gainz':'Alla tre bonuspass klara'}</p>
        </article>
      })}
    </>}
    {error&&<p role="alert" className="sl-live-error">{error}</p>}
  </section>
}

export function MemoryOffer({proposal,previous,busy,onSave,onCancel}){
  const [value,setValue]=useState(proposal.value)
  const {key}=proposal
  const warning=memoryError({[key]:value})
  return <section aria-label="Spara i mitt minne" className="sl-memory sl-memory-offer">
    <label>{memoryFields[key].label}
      <input value={value} autoComplete="off" disabled={busy} maxLength={memoryLimit} onChange={e=>setValue(e.target.value)}/>
    </label>
    {previous&&<p>Du byter ut ”{previous}”.</p>}
    <p>{key==='swimmer'||key==='firstStroke'?'Det här minnet stannar mellan oss i Simkoll.':'När jag svarar med AI får OpenAI mina avatarminnen. Spara bara påhittade saker om mig.'}</p>
    {warning&&<p role="alert">{warning}</p>}
    <div><button type="button" onClick={onCancel} disabled={busy}>Bara nu</button>
      <button type="button" className="sl-memory-save" disabled={busy||!!warning||!value.trim()}
        onClick={()=>onSave(value.trim())}>{busy?'Sparar…':'Kom ihåg'}</button></div>
  </section>
}
