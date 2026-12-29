import React,{useEffect,useRef,useState} from 'react'
import { appleReplay,shortcutSwim } from './apple-swim.js'
import { LegendsBeta } from './swim-legends.jsx'

const clock=seconds=>Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0')
const meters=session=>session.distance.toLocaleString('sv-SE')+' m'

function Preview({session,code,profileId,legendsEnabled,clear}){
  const [pool,choosePool]=useState(session.pool||0)
  const [stroke,chooseStroke]=useState(0)
  const workout=legendsEnabled&&pool?appleReplay(session,pool,stroke):null
  return <div className="apple-preview">
    <strong>{session.date} {session.time}</strong>
    <dl>
      <div><dt>Distans</dt><dd>{meters(session)}</dd></div>
      <div><dt>Passtid</dt><dd>{clock(session.seconds)}</dd></div>
      <div><dt>Per 100 m</dt><dd>{clock(Math.round(session.seconds*100/session.distance))}</dd></div>
    </dl>
    {legendsEnabled&&<>
      <strong>Prova i Passreplay 3D</strong>
      <p>Välj bana och simsätt för att se din snittfart. Vi fördelar passtiden jämnt över längderna. Längdtider och vilor saknas i sammanfattningen.</p>
      <div className="apple-options">
        <label>Bassäng
          <select value={pool} onChange={event=>choosePool(Number(event.target.value))}>
            <option value="0">Välj bana</option>
            <option value="25">25 m</option><option value="50">50 m</option>
          </select>
        </label>
        <label>Simsätt i 3D
          <select value={stroke} onChange={event=>chooseStroke(Number(event.target.value))}>
            {['Frisim','Ryggsim','Bröstsim','Fjärilsim'].map((name,i)=><option key={name} value={i}>{name}</option>)}
          </select>
        </label>
      </div>
      {workout?<LegendsBeta {...{code,profileId,workout}} refresh={clear}/>:pool>0&&<p>Kontrollera passtiden och att distansen går jämnt upp i hela längder på vald bana.</p>}
    </>}
  </div>
}

export default function AppleHealth(props){
  const picker=useRef(null),job=useRef(null),text=useRef(null)
  const [percent,report]=useState(null)
  const [error,warn]=useState('')
  const [sessions,show]=useState([])
  const [index,select]=useState(0)
  const busy=percent!==null
  useEffect(()=>()=>job.current?.terminate(),[])
  function clear(){
    job.current?.terminate()
    job.current=null
    if(text.current)text.current.value=''
    report(null);warn('');show([]);select(0)
  }
  function load(input){
    const file=input.files[0]
    input.value=''
    if(!file)return
    clear()
    report(0)
    const fail=()=>{clear();warn('Filen kunde inte läsas. Prova att öppna XML-filen i exporten.')}
    try{
      const worker=new Worker(new URL('./apple-health.worker.js',import.meta.url),{type:'module'})
      job.current=worker
      worker.onmessage=({data})=>{
        if(job.current!==worker)return
        if(data.percent!=null)return report(data.percent)
        clear()
        if(data.error)warn(data.error)
        else show(data.sessions)
      }
      worker.onerror=()=>{if(job.current===worker)fail()}
      worker.postMessage(file)
    }catch{fail()}
  }
  function paste(event){
    event.preventDefault()
    warn('');select(0);show([])
    try{
      show([shortcutSwim(text.current.value)])
      text.current.value=''
    }catch(error){warn(error.message)}
  }
  return <section className="flight-profile-setting apple-health">
    <details onToggle={event=>{if(event.target===event.currentTarget&&!event.currentTarget.open)clear()}}>
      <summary>Apple Hälsa · Simpass</summary>
      <p>Visa dina senaste simpass från Apple Watch. Filen läses bara på den här enheten. Inga hälsodata skickas till Simkoll. När du stänger rutan försvinner förhandsvisningen. Den ger ingen närvaro eller energi.</p>
      <p>Öppna Hälsa på iPhone, tryck på profilbilden och välj <b>Exportera alla hälsodata</b>. Spara i Filer och välj din zip-fil här. Exporten innehåller även andra privata uppgifter.</p>
      <input hidden ref={picker} type="file" accept=".zip,.xml" aria-label="Välj export från Apple Hälsa" onChange={event=>load(event.target)}/>
      <div className="settings-actions">
        <button type="button" className="primary-button" disabled={busy} onClick={()=>picker.current.click()}>
          {busy?'Läser filen…':'Välj zip eller XML'}
        </button>
        {(busy||error||sessions.length>0)&&<button type="button" className="text-button" onClick={clear}>{busy?'Avbryt':'Rensa'}</button>}
      </div>
      {busy&&<label role="status">Läser simpass · {percent} % av filen<progress max="100" value={percent}/></label>}
      <details className="apple-shortcut">
        <summary>Testa med Genvägar på iPhone</summary>
        <p>Om du vill dela ett enda pass kan du kopiera en rad med datum, meter och minuter. Du kan också skriva in värdena själv.</p>
        <ol>
          <li>Skapa en genväg som heter <b>Simkoll Simpass</b> i appen Genvägar.</li>
          <li>Prova Hitta hälsoprover och välj simdistans om den finns. Begränsa till tiden för ett enda pass och summera värdena i meter från en enda källa. Godkänn läsning på din iPhone.</li>
          <li>Använd Fråga efter inmatning för datum och minuter, och även för meter om du saknar simdistans i Genvägar.</li>
          <li>Skapa en textrad med datum (åååå-mm-dd), meter och minuter åtskilda av semikolon. Avsluta med Kopiera till urklipp.</li>
        </ol>
        <a href="shortcuts://run-shortcut?name=Simkoll%20Simpass">Kör min installerade genväg ↗</a>
        <form onSubmit={paste} autoComplete="off">
          <label>Klistra in raden här
            <input ref={text} placeholder="2026-12-28;1500;32,5" type="text" required maxLength={100} spellCheck={false} disabled={busy}/>
          </label>
          <button type="submit" className="secondary-button" disabled={busy}>Visa simpass</button>
        </form>
      </details>
      {error&&<p role="alert">{error}</p>}
      {sessions.length>1&&<label>Välj simpass · de {sessions.length} senaste med tid och distans
        <select value={index} onChange={event=>select(Number(event.target.value))}>
          {sessions.map((item,i)=><option value={i} key={i}>{item.date} {item.time} · {meters(item)}</option>)}
        </select>
      </label>}
      {sessions[index]&&<Preview key={index} session={sessions[index]} clear={clear} {...props}/>}
    </details>
  </section>
}
