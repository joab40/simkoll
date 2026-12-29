import React,{useEffect,useState} from 'react'
import { offlineDays,roomCapacity,roomReserve } from '../shared/legends-room.js'

const number=n=>n.toLocaleString('sv-SE')
export default function RoomSettings({code,send,onSaved}){
  const [data,setData]=useState(null)
  const [draft,edit]=useState(null)
  const [error,fail]=useState('')
  const [notice,report]=useState('')
  const [busy,wait]=useState(false)
  const [refresh,load]=useState(0)
  function show(next){
    const {perPlayer,tokens,groups}=next
    const players=new Set(groups.flatMap(g=>g.people.map(p=>p.id)))
    setData(next)
    edit({allowed:next.allowed.filter(id=>players.has(id)),perPlayer,tokens,offline:!!next.offline,
      betaAcross:!!next.betaAcross,betaAutomatic:!!next.betaAutomatic})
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
    report('')
    try{
      const next=await send(code,{action:'room-set',enabled,config:data.config,...(enabled&&draft)})
      show(next)
      onSaved?.(next.config)
      if(!enabled)load(n=>n+1)
    }catch(e){fail(e.message||'Kunde inte spara AI-inställningarna.')}
    finally{wait(false)}
  }
  async function run(){
    if(!window.confirm('Starta ett automatiskt samtal för två deltagare nu? Försöket räknas in i dagens gränser.'))return
    fail('')
    report('')
    wait(true)
    try{
      const {attempts,ready}=await send(code,{action:'room-run',config:data.config})
      report(ready?'Samtalet är klart. Båda kan läsa det under Min dag på avatarkortet.':
        attempts?'Försöket gav inga repliker. Kontrollera Loggar.':
        'Inget par kunde träffas just nu. Kontrollera att båda är aktiva, ser varandra och har samtal kvar idag.')
    }catch(e){fail(e.message||'Kunde inte starta samtalet.');wait(false);return}
    load(n=>n+1)
  }
  const today=data?.today
  const allowed=draft?.allowed||[]
  const changed=data&&(!data.enabled||draft.offline!==!!data.offline||draft.perPlayer!==data.perPlayer||
    draft.betaAcross!==!!data.betaAcross||draft.betaAutomatic!==!!data.betaAutomatic||
    draft.tokens!==data.tokens||allowed.length!==data.allowed.length||allowed.some(id=>!data.allowed.includes(id)))
  function select(id){
    edit({...draft,allowed:allowed.includes(id)?allowed.filter(k=>k!==id):[...allowed,id]})
  }
  return <section className="legends-beta-settings legends-hangout-settings sl-room-settings" aria-label="AI och tokens">
    <div className="sl-room-head">
      <h2>AI och tokens · Klubbrummet</h2>
      {data&&<b data-on={data.enabled}>{data.enabled?'På · '+data.allowed.length+' valda':'Avstängt'}</b>}
    </div>
    <div><p>Välj vilka avatarer som får prata med varandra. För livesamtal tackar båda ja under Alla simmare samtidigt. Varje par får högst ett samtal per dag, även om automatiska samtal är på.</p>
      <p>AI skriver fyra repliker i ett anrop. Bara färdiga speltexter om teknik och gester skickas. Fri chatt styr du separat under Moduler → Swim Legends.</p>
    </div>
    {today&&<>
      <div className="sl-room-usage">
        <h3>Idag · {data.model}</h3>
        <div><div><b>{today.ready}</b> samtal · {today.calls} anrop{today.automatic>0&&' · '+today.automatic+' automatiska'}</div>
          <div><b>{number(today.used)}</b> av {number(data.tokens)} tokens</div>
          <div><b>{today.usd==null?'Pris saknas':today.usd.toLocaleString('sv-SE',{minimumFractionDigits:4,maximumFractionDigits:6})+' USD'}</b> uppskattat</div>
        </div>
        <progress value={today.used+today.reserved} max={data.tokens} aria-label="Använda och reserverade tokens"/>
        <p>{today.reserved>0&&number(today.reserved)+' tokens reserverade för pågående eller omätta anrop. '}Se Fler → Loggar → Klubbrummet för detaljer. Varje anrop räknas en gång.</p>
      </div>
      <div className="sl-room-auto">
        <h3>Tränarstyrt betatest</h3>
        <p>Gäller bara deltagarna du väljer nedan. Båda valen är av från början.</p>
        <label><input type="checkbox" checked={draft.betaAcross} disabled={busy}
          onChange={e=>edit({...draft,betaAcross:e.target.checked})}/>
          Visa testgruppen för varandra över gruppgränserna</label>
        <p>De ser varandras avatar, smeknamn, nivå och grupp på kartan, i Klubbrummet och i övningslag. Ingen behöver slå på delning med hela klubben. PB och tävlingslag har egna inställningar.</p>
        <label><input type="checkbox" checked={draft.betaAutomatic} disabled={busy}
          onChange={e=>edit({...draft,betaAutomatic:e.target.checked,offline:e.target.checked})}/>
          Automatiska avatarsamtal utan godkännande i spelet</label>
        <p>De valda avatarerna kan prata även när simmarna är utloggade. Gäller tills du stänger av. Varje simmare kan pausa sina samtal.</p>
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
      <div className="sl-room-auto">
        {draft.betaAutomatic?<h3>Automatiska samtal · Tränarstyrt</h3>:
          <label><input type="checkbox" checked={draft.offline} disabled={busy} onChange={e=>edit({...draft,offline:e.target.checked})}/>
            Tillåt automatiska samtal med simmarnas godkännande</label>}
        {draft.offline&&<>
          {!draft.betaAutomatic&&<p>Varje simmare väljer själv att delta i {offlineDays} dygn under Klubbrummet → Alla simmare.</p>}
          <p>Högst ett automatiskt försök per avatar och dag inom gränserna ovan. Båda kan läsa samtalet under Min dag.</p>
          <p>{data.scheduled===false?'Schemat är pausat. CRON_SECRET saknas på servern. Du kan ändå prova manuellt.':
            'Spelet söker par dagligen runt kl. 11 på vintern och kl. 12 på sommaren, svensk tid.'}</p>
          {changed&&<p>Spara ändringarna för att kunna starta ett samtal direkt.</p>}
          {!changed&&data.enabled&&data.offline&&<>
            <b>{data.opted} av {data.allowed.length} {data.betaAutomatic?'är med i testet för automatiska samtal':'har tackat ja'}</b>
            {data.opted<2&&<p>Välj Hämta aktuella värden när två spelare är med.</p>}
            <button type="button" className="secondary-button" disabled={busy||changed||data.opted<2||today.used+today.reserved+roomReserve>data.tokens}
              onClick={run}>Starta ett samtal nu</button>
            <p>Spelet väljer ett par bland deltagarna. Försöket räknas in i dagens gränser.</p>
            {notice&&<p role="status">{notice}</p>}
          </>}
        </>}
      </div>
      <div><h3>Välj deltagare · {allowed.length} av {roomCapacity}</h3>
        {data.groups.map(g=><fieldset key={g.id} disabled={busy}>
          <legend>{g.name}</legend>
          {g.people.map(p=><label key={p.id}><input type="checkbox" checked={allowed.includes(p.id)}
            onChange={()=>select(p.id)} disabled={!allowed.includes(p.id)&&allowed.length>=roomCapacity}/>
            {p.nickname} <small>{data.groups.length>1&&(p.across?'Hela klubben · ':allowed.includes(p.id)&&draft.betaAcross?'Betagrupp · ':'Egen grupp · ')}{today.counts[p.id]||0} idag</small>
          </label>)}
        </fieldset>)}
        <p>Välj minst två spelare i Klubbrummet. Siffran vid namnet räknar även försök.</p>
        {!draft.betaAcross&&data.groups.length>1&&<p>För samtal mellan grupper behöver du slå på synlighet för testgruppen eller så behöver båda simmarna dela sina avatarer med andra grupper.</p>}
        {data.enabled&&<p>Om du sparar ändringar avslutas besöken och tidigare samtal tas bort. Dagens förbrukning ligger kvar.{draft.offline&&!draft.betaAutomatic&&' Simmarna behöver tacka ja igen.'}</p>}
      </div>
      <button type="button" className="primary-button" disabled={busy||!changed||allowed.length<2||!Number.isInteger(draft.tokens)||draft.tokens<roomReserve||draft.tokens>50000}
        onClick={()=>save(true)}>{data.enabled?'Spara ändringar':'Aktivera för valda avatarer'}</button>
      {data.enabled&&<button type="button" className="secondary-button" disabled={busy} onClick={()=>save(false)}>{data.betaAcross?'Stäng av avatarsamtal och testgruppens synlighet':'Stäng av avatarsamtal'}</button>}
    </>}
    {busy&&<p role="status">Uppdaterar…</p>}
    {error&&<p role="alert">{error}</p>}
    <button type="button" className="text-button" disabled={busy} onClick={()=>load(n=>n+1)}>Hämta aktuella värden</button>
  </section>
}
