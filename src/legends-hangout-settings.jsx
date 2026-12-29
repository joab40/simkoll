import React,{useEffect,useState} from 'react'

export function HangoutSettings({code,send}){
  const [data,setData]=useState(null)
  const [pair,choose]=useState(['',''])
  const [saving,wait]=useState(false)
  const [error,fail]=useState('')
  const [attempt,load]=useState(0)
  useEffect(()=>{
    let current=true
    fail('')
    send(code,{action:'hangout-options'}).then(result=>{
      if(!current)return
      setData(result)
      choose(result.pair||['',''])
    }).catch(e=>{if(current)fail(e.message||'Kunde inte läsa Simhäng.')})
    return ()=>{current=false}
  },[code,send,attempt])
  async function toggle(){
    wait(true)
    fail('')
    try{
      const result=await send(code,{action:'hangout-set',enabled:!data.enabled,config:data.config,...(!data.enabled&&{pair})})
      setData(result)
      if(!result.enabled){choose(['','']);load(n=>n+1)}
    }catch(e){fail(e.message||'Kunde inte spara Simhäng.')}
    finally{wait(false)}
  }
  const people=data?.groups.flatMap(g=>g.people.map(p=>({...p,group:g.id,label:p.nickname+' · '+g.name})))||[]
  const first=people.find(p=>p.id===pair[0])
  return <section className="legends-beta-settings legends-hangout-settings">
    <div><h2>Simhäng{data&&(data.enabled?' · På för två':' · Avstängt')}</h2>
      <p>Två klubbkompisar kan bjuda in varandra i Klubbrummet och på kartan. De väljer bland färdiga repliker. Efter tre möten som båda valt att räkna lär sig avatarerna varandras segergest.</p>
      <p>Över gruppgränsen behöver båda ingå i samma synliga betagrupp eller ha valt att synas för andra grupper.</p>
      <p>Spelarna startar själva mötet och kan tacka nej eller lämna. Inga notiser skickas. När du stänger av försvinner även parets framsteg.</p>
    </div>
    {data?.enabled?<p role="status">{pair.map(id=>people.find(p=>p.id===id)?.label||'Spelare ej tillgänglig').join(' och ')}</p>:
      !data?!error&&<p role="status">Hämtar klubbkompisar…</p>:
      !people.length?<p>Minst två betaspelare behöver gå med i Klubbrummet.</p>:
      [0,1].map(i=><label key={i}>Klubbkompis {i+1}
        <select value={pair[i]} disabled={saving||i===1&&!first}
          onChange={e=>choose(i?[pair[0],e.target.value]:[e.target.value,''])}>
          <option value="">Välj spelare</option>
          {people.filter(p=>!i||first&&p.id!==first.id&&(p.group===first.group||p.across&&first.across||p.betaAcross&&first.betaAcross))
            .map(p=><option key={p.id} value={p.id}>{p.label}</option>)}
        </select>
      </label>)}
    {data&&(data.enabled||people.length>0)&&<button type="button" className={data.enabled?'secondary-button':'primary-button'}
      onClick={toggle} disabled={saving||!data.enabled&&!pair.every(Boolean)}>
      {saving?'Sparar…':data.enabled?'Stäng av Simhäng':'Öppna Simhäng för paret'}
    </button>}
    {error&&<p role="alert">{error} <button type="button" className="text-button" onClick={()=>load(n=>n+1)}>Hämta igen</button></p>}
  </section>
}
