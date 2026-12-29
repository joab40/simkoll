import React,{useEffect,useState} from 'react'
import { roomCapacity,roomReserve } from '../shared/legends-room.js'

const number=n=>n.toLocaleString('sv-SE')
export default function RoomSettings({code,send}){
  const [data,setData]=useState(null)
  const [draft,edit]=useState(null)
  const [error,fail]=useState('')
  const [busy,wait]=useState(false)
  const [refresh,load]=useState(0)
  function show(next){
    const {perPlayer,tokens,groups}=next
    const players=new Set(groups.flatMap(g=>g.people.map(p=>p.id)))
    setData(next)
    edit({allowed:next.allowed.filter(id=>players.has(id)),perPlayer,tokens})
  }
  useEffect(()=>{
    let current=true
    wait(true)
    fail('')
    send(code,{action:'room-options'}).then(next=>{if(current)show(next)})
      .catch(e=>{if(current)fail(e.message||'Kunde inte läsa AI-inställningarna.')})
      .finally(()=>{if(current)wait(false)})
    return ()=>{current=false}
  },[code,send,refresh])
  async function save(enabled){
    wait(true)
    fail('')
    try{
      const next=await send(code,{action:'room-set',enabled,config:data.config,...(enabled&&draft)})
      show(next)
      if(!enabled)load(n=>n+1)
    }catch(e){fail(e.message||'Kunde inte spara AI-inställningarna.')}
    finally{wait(false)}
  }
  const today=data?.today
  const allowed=draft?.allowed||[]
  function select(id){
    edit({...draft,allowed:allowed.includes(id)?allowed.filter(k=>k!==id):[...allowed,id]})
  }
  return <section className="legends-beta-settings legends-hangout-settings sl-room-settings" aria-label="AI och tokens">
    <div className="sl-room-head">
      <h2>AI och tokens · Klubbrummet</h2>
      {data&&<b data-on={data.enabled}>{data.enabled?'På · '+data.allowed.length+' valda':'Avstängt'}</b>}
    </div>
    <div><p>Välj vilka avatarer som får prata med varandra. Båda simmarna behöver tacka ja för besöket och ha Alla simmare öppet. En ny kompis per samtal, högst ett samtal per par och dag.</p>
      <p>AI skriver fyra repliker i ett anrop. Bara färdiga speltexter om teknik och gester skickas. Fri chatt styr du separat under Moduler → Swim Legends.</p>
    </div>
    {today&&<>
      <div className="sl-room-usage">
        <h3>Idag · {data.model}</h3>
        <div><div><b>{today.ready}</b> samtal · {today.calls} anrop</div>
          <div><b>{number(today.used)}</b> av {number(data.tokens)} tokens</div>
          <div><b>{today.usd==null?'Pris saknas':today.usd.toLocaleString('sv-SE',{minimumFractionDigits:4,maximumFractionDigits:6})+' USD'}</b> uppskattat</div>
        </div>
        <progress value={today.used+today.reserved} max={data.tokens} aria-label="Använda och reserverade tokens"/>
        <p>{today.reserved>0&&number(today.reserved)+' tokens reserverade för pågående eller omätta anrop. '}Se Fler → Loggar → Klubbrummet för detaljer. Varje anrop räknas en gång.</p>
      </div>
      <label>Samtal per avatar och dag
        <select value={draft.perPlayer} disabled={busy} onChange={e=>edit({...draft,perPlayer:Number(e.target.value)})}>
          {[1,2,3,4].map(n=><option key={n} value={n}>{n}</option>)}
        </select>
      </label>
      <label>Tokens per dag för rummet
        <input type="number" inputMode="numeric" min={roomReserve} max={50000} disabled={busy} value={draft.tokens}
          onChange={e=>edit({...draft,tokens:e.target.value===''?'':Number(e.target.value)})}/>
      </label>
      <p>Vi reserverar {number(roomReserve)} tokens före varje anrop och räknar av faktisk förbrukning efteråt. Klubbens månadstak gäller också. Dagen börjar om vid svensk midnatt.</p>
      <div><h3>Välj deltagare · {allowed.length} av {roomCapacity}</h3>
        {data.groups.map(g=><fieldset key={g.id} disabled={busy}>
          <legend>{g.name}</legend>
          {g.people.map(p=><label key={p.id}><input type="checkbox" checked={allowed.includes(p.id)}
            onChange={()=>select(p.id)} disabled={!allowed.includes(p.id)&&allowed.length>=roomCapacity}/>
            {p.nickname} <small>{today.counts[p.id]||0} idag</small>
          </label>)}
        </fieldset>)}
        <p>Välj minst två spelare i Klubbrummet. För att prata över gruppgränserna behöver båda ha valt att synas för andra grupper. Siffran vid namnet räknar även försök.</p>
        {data.enabled&&<p>Ändringar avslutar aktuella besök och tar bort dagens repliker och samtalstips. Förbrukningen ligger kvar.</p>}
      </div>
      <button type="button" className="primary-button" disabled={busy||allowed.length<2||!Number.isInteger(draft.tokens)||draft.tokens<roomReserve||draft.tokens>50000}
        onClick={()=>save(true)}>{data.enabled?'Spara ändringar':'Aktivera för valda avatarer'}</button>
      {data.enabled&&<button type="button" className="secondary-button" disabled={busy} onClick={()=>save(false)}>Stäng av avatarsamtal</button>}
    </>}
    {busy&&<p role="status">Uppdaterar…</p>}
    {error&&<p role="alert">{error}</p>}
    <button type="button" className="text-button" disabled={busy} onClick={()=>load(n=>n+1)}>Hämta aktuella värden</button>
  </section>
}
