import React,{useEffect,useState} from 'react'
import { offlineDays,roomCapacity,roomReserve } from '../shared/legends-room.js'
import TechniqueLog from './legends-technique-log.jsx'

const number=n=>n.toLocaleString('sv-SE')
function conversationPairs(data){
  if(!data?.offline)return []
  const players=data.groups.flatMap(g=>g.people.filter(p=>data.allowed.includes(p.id))
    .map(p=>({...p,group:g.id,label:p.nickname+' · '+g.name})))
  return players.flatMap((a,i)=>players.slice(i+1)
    .filter(b=>data.betaAcross||a.group===b.group||a.across&&b.across)
    .map(b=>({key:a.id+':'+b.id,ids:[a.id,b.id],label:a.label+' och '+b.label,names:a.nickname+' och '+b.nickname})))
}

export default function RoomSettings({code,send,onSaved}){
  const [data,setData]=useState(null)
  const [draft,edit]=useState(null)
  const [pairKey,choosePair]=useState('')
  const [confirming,confirmRun]=useState(false)
  const [error,fail]=useState('')
  const [notice,report]=useState('')
  const [busy,wait]=useState(false)
  const [refresh,load]=useState(0)
  function show(next){
    const {perPlayer,tokens,groups}=next
    const players=new Set(groups.flatMap(g=>g.people.map(p=>p.id)))
    confirmRun(false)
    setData(next)
    edit({allowed:next.allowed.filter(id=>players.has(id)),perPlayer,tokens,offline:!!next.offline,
      betaAcross:!!next.betaAcross,betaTogether:!!next.betaTogether,betaAutomatic:!!next.betaAutomatic})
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
    if(!confirming||cannotRun)return
    confirmRun(false)
    fail('')
    report('')
    wait(true)
    try{
      const {attempts,ready}=await send(code,{config:data.config,...(pair?{action:'room-run-pair',pair:pair.ids}:{action:'room-run'})})
      report(ready?'Samtalet är klart. '+(pair?pair.names:'Båda')+' kan läsa det under Min dag på avatarkortet.':
        attempts?'Försöket gav inga repliker. Kontrollera Loggar.':
        pair?'Det valda paret kunde inte träffas just nu. Kontrollera deltagande, synlighet och dagens gränser. Ingen annan valdes.':
        'Inget par kunde träffas just nu. Kontrollera att båda är aktiva, ser varandra och har samtal kvar idag.')
    }catch(e){fail(e.message||'Kunde inte starta samtalet.');wait(false);return}
    load(n=>n+1)
  }
  const today=data?.today
  const pairs=conversationPairs(data)
  const pair=pairs.find(p=>p.key===pairKey)
  const allowed=draft?.allowed||[]
  const capacity=draft?.betaTogether&&!data?.learning?3:roomCapacity
  const candidates=data?.groups.flatMap(g=>g.people.map(p=>p.id))||[]
  const expanding=data?.enabled&&draft.betaAutomatic&&data.betaAutomatic&&data.betaAcross===draft.betaAcross&&
    data.betaTogether===draft.betaTogether&&allowed.length>data.allowed.length&&data.allowed.every(id=>allowed.includes(id))
  const changed=data&&(!data.enabled||draft.offline!==!!data.offline||draft.perPlayer!==data.perPlayer||
    draft.betaTogether!==!!data.betaTogether||draft.betaAcross!==!!data.betaAcross||draft.betaAutomatic!==!!data.betaAutomatic||
    draft.tokens!==data.tokens||allowed.length!==data.allowed.length||allowed.some(id=>!data.allowed.includes(id)))
  const cannotRun=busy||changed||!today||(!!pairKey&&!pair)||data.opted<2||today.used+today.reserved+roomReserve>data.tokens
  useEffect(()=>{if(changed)confirmRun(false)},[changed])
  function select(id){
    edit({...draft,allowed:allowed.includes(id)?allowed.filter(k=>k!==id):[...allowed,id]})
  }
  return <section className="legends-beta-settings legends-hangout-settings sl-room-settings" aria-label="AI och tokens">
    <div className="sl-room-head">
      <h2>AI och tokens · Klubbrummet</h2>
      {data&&<b data-on={data.enabled}>{data.enabled?'På · '+data.allowed.length+' valda':'Avstängt'}</b>}
    </div>
    <div><p>Välj vilka avatarer som får prata med varandra. För livesamtal tackar båda ja under Alla simmare samtidigt. Varje par får högst ett samtal per dag, även om automatiska samtal är på.</p>
      <p>AI skriver fyra repliker i ett anrop. Bara färdiga speltexter om teknik och gester skickas. Om spelarna delar favoriter kan spelet lägga till två repliker utan extra AI-anrop. Fri chatt styr du separat under Moduler → Swim Legends.</p>
    </div>
    {today&&<>
      <div className="sl-room-usage">
        <h3>Idag · {data.model}</h3>
        <div><div><b>{today.ready}</b> samtal · {today.calls} anrop{today.automatic>0&&' · '+today.automatic+(today.automatic===1?' automatiskt':' automatiska')}</div>
          <div><b>{number(today.used)}</b> av {number(data.tokens)} tokens</div>
          <div><b>{today.usd==null?'Pris saknas':today.usd.toLocaleString('sv-SE',{minimumFractionDigits:4,maximumFractionDigits:6})+' USD'}</b> uppskattat</div>
        </div>
        <progress value={today.used+today.reserved} max={data.tokens} aria-label="Använda och reserverade tokens"/>
        <p>{today.reserved>0&&number(today.reserved)+' tokens reserverade för pågående eller omätta anrop. '}Se Fler → Loggar → Klubbrummet för detaljer. Varje anrop räknas en gång.</p>
      </div>
      {data.learning?<TechniqueLog lessons={data.learningLog}/>:data.togetherAvailable&&<p>Kör SQL 217 för teknikminnen, lärandelogg och gemensamt spel för upp till {roomCapacity} deltagare.</p>}
      <div className="sl-room-auto">
        <h3>Tränarstyrt betatest</h3>
        <p>{allowed.length?<>Valda spelare · <b>{data.groups.flatMap(g=>g.people.filter(p=>allowed.includes(p.id)).map(p=>p.nickname)).join(', ')}</b></>:'Välj deltagare nedan. Bara de valda spelarna ingår i testet.'}</p>
        {data.singleGroup?<p>Välj Enskilda simmare som betamålgrupp för att spela över gruppgränserna.</p>:data.togetherAvailable?<><label><input type="checkbox" checked={draft.betaTogether} disabled={busy||(!data.learning&&allowed.length>3)}
          onChange={e=>edit({...draft,betaTogether:e.target.checked,betaAcross:e.target.checked})}/>
          Spela tillsammans över gruppgränserna</label>
          <p>Välj 2–{data.learning?roomCapacity:3} spelare. De ser varandra på kartan och i Klubbrummet, kan vinka, spela Simhäng, dela spel-PB, duellera och tävla ihop. Deras träningsgrupper i Simkoll ligger kvar.</p>
        </>:<p>Kör SQL 216 för att öppna hela spelet över gruppgränserna.</p>}
        {!draft.betaTogether&&<details open={draft.betaAcross||!data.togetherAvailable}>
          <summary>{draft.betaAcross?'Enbart synlighet är på':'Enbart synlighet för 2–12 spelare'}</summary>
          <label><input type="checkbox" checked={draft.betaAcross} disabled={busy}
            onChange={e=>edit({...draft,betaAcross:e.target.checked})}/>
            Visa testgruppen för varandra över gruppgränserna</label>
          <p>Kartan, Klubbrummet och övningslag. Spel-PB och tävlingslag behåller sina vanliga regler.</p>
        </details>}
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
            <label className="sl-run-pair">Par för det här samtalet
              <select value={pairKey} disabled={busy} onChange={e=>{choosePair(e.target.value);confirmRun(false);report('');fail('')}}>
                <option value="">Låt spelet välja</option>
                {pairKey&&!pair&&<option value={pairKey} disabled>Paret är inte längre tillgängligt</option>}
                {pairs.map(p=><option key={p.key} value={p.key}>{p.label}</option>)}
              </select>
            </label>
            {confirming?<div className="sl-confirm-run" role="group" aria-label="Bekräfta avatarsamtal">
              <strong role="status">{pair?'Starta ett samtal mellan '+pair.names+' nu?':'Låta spelet välja två deltagare och starta samtalet nu?'}</strong>
              <p>Försöket räknas för båda idag. Rummet reserverar {number(roomReserve)} tokens och räknar sedan av faktisk förbrukning.</p>
              <div>
                <button type="button" className="secondary-button" onClick={()=>confirmRun(false)}>Avbryt</button>
                <button type="button" className="primary-button" disabled={cannotRun} onClick={run}>Bekräfta och starta</button>
              </div>
            </div>:<>
              <button type="button" className="secondary-button" disabled={cannotRun}
                onClick={()=>{report('');fail('');confirmRun(true)}}>Starta ett samtal nu</button>
              <p>Valet gäller bara det här försöket och ändrar inte testgruppen. Försöket räknas in i dagens gränser.</p>
            </>}
            {notice&&<p role="status">{notice}</p>}
          </>}
        </>}
      </div>
      <div><div className="sl-room-head">
          <h3>Välj deltagare · {allowed.length} av {candidates.length} valda</h3>
          <button type="button" className="secondary-button" disabled={busy||candidates.length>capacity||allowed.length===candidates.length}
            onClick={()=>edit({...draft,allowed:candidates})}>Välj alla betatestare</button>
        </div>
        <p>Här visas betatestare med en avatar i Klubbrummet. Nya spelare väljs separat. Högst {capacity} kan delta samtidigt.</p>
        {candidates.length>capacity&&<p role="status">{data.learning?'Välj vilka '+capacity+' som ska delta.':'Kör SQL 217 för att välja fler än tre i gemensamt spel.'}</p>}
        {data.groups.map(g=><fieldset key={g.id} disabled={busy}>
          <legend>{g.name}</legend>
          {g.people.map(p=><label key={p.id}><input type="checkbox" checked={allowed.includes(p.id)}
            onChange={()=>select(p.id)} disabled={!allowed.includes(p.id)&&allowed.length>=capacity}/>
            {p.nickname} <small>{data.groups.length>1&&(p.across?'Hela klubben · ':allowed.includes(p.id)&&draft.betaAcross?'Betagrupp · ':'Egen grupp · ')}{today.counts[p.id]||0} idag</small>
          </label>)}
        </fieldset>)}
        <p>Välj minst två spelare i Klubbrummet. Siffran vid namnet räknar även försök.</p>
        {!draft.betaAcross&&data.groups.length>1&&<p>För samtal mellan grupper behöver du slå på synlighet för testgruppen eller så behöver båda simmarna dela sina avatarer med andra grupper.</p>}
        {data.enabled&&<p>{expanding?'Nya deltagare får automatiska samtal. Pågående besök avslutas. Befintliga par behåller sina färdiga samtal.':'Om du sparar ändringar avslutas besöken och tidigare samtal tas bort.'} {data.betaTogether&&!expanding&&<b>Om du tar bort en spelare eller stänger av gemensamt spel raderas berörda betautmaningar och framsteg i Simhäng. </b>}Dagens förbrukning ligger kvar.{data.learning&&' Spelarna behåller sina teknikminnen.'}{draft.offline&&!draft.betaAutomatic&&' Simmarna behöver tacka ja igen.'}</p>}
      </div>
      <button type="button" className="primary-button" disabled={busy||!changed||allowed.length<2||allowed.length>capacity||!Number.isInteger(draft.tokens)||draft.tokens<roomReserve||draft.tokens>50000}
        onClick={()=>save(true)}>{data.enabled?'Spara ändringar':'Aktivera för valda avatarer'}</button>
      {data.enabled&&<button type="button" className="secondary-button" disabled={busy} onClick={()=>save(false)}>{data.betaTogether?'Stäng av gemensamt spel och avatarsamtal':data.betaAcross?'Stäng av avatarsamtal och testgruppens synlighet':'Stäng av avatarsamtal'}</button>}
    </>}
    {busy&&<p role="status">Uppdaterar…</p>}
    {error&&<p role="alert">{error}</p>}
    <button type="button" className="text-button" disabled={busy} onClick={()=>load(n=>n+1)}>Hämta aktuella värden</button>
  </section>
}
