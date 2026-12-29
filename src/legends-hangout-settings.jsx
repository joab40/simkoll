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
  const together=people.filter(p=>data?.together?.includes(p.id))
  const compatible=(a,b)=>a.id!==b.id&&(a.group===b.group||a.across&&b.across||a.betaAcross&&b.betaAcross)&&
    !(together.includes(a)&&together.includes(b))
  const partners=first?people.filter(p=>compatible(first,p)):[]
  const choices=people.filter(p=>people.some(other=>compatible(p,other)))
  return <section className="legends-beta-settings legends-hangout-settings">
    <div className="sl-room-head">
      <h2>Simhäng · Minispel för två</h2>
      <b data-on={!!together.length||!!data?.enabled}>Manuellt · 0 tokens</b>
    </div>
    <div>
      <p>Två spelare bjuder in varandra på kartan eller i Klubbrummet och väljer bland färdiga svar. Efter tre sparade möten lär sig avatarerna varandras segergest.</p>
      {together.length>0?<p role="status"><strong>Ingår för {together.map(p=>p.nickname).join(', ')}.</strong> Spelarna väljer själva vem de vill möta. Du behöver inte välja par här.</p>:
        <p>Vill du att alla i betagruppen ska kunna spela ihop? Slå på <strong>Spela tillsammans över gruppgränserna</strong> under Tränarstyrt betatest ovan och spara.</p>}
      <p>Automatiska AI-samtal styr du separat under AI och tokens.</p>
    </div>
    {data?.enabled?<div>
      <p role="status"><strong>Fast par</strong> · {pair.map(id=>people.find(p=>p.id===id)?.label||'Spelare ej tillgänglig').join(' och ')}</p>
      <p>Om du stänger av det fasta paret raderas parets sparade möten. Betagruppen kan fortsätta spela.</p>
      <button type="button" className="secondary-button" disabled={saving} onClick={toggle}>{saving?'Sparar…':'Stäng av fast par'}</button>
    </div>:!data?!error&&<p role="status">Hämtar klubbkompisar…</p>:
      !choices.length?!together.length&&<p>För ett fast par behöver två spelare vara med i Klubbrummet och kunna se varandra.</p>:
      <details className="sl-manual-pair">
        <summary>{together.length?'Välj ett separat fast par':'Välj ett fast par i stället'}</summary>
        <div>
          {[choices,partners].map((options,i)=><label key={i}>Spelare {i+1}
            <select value={pair[i]} disabled={saving||i===1&&!first}
              onChange={e=>choose(i?[pair[0],e.target.value]:[e.target.value,''])}>
              <option value="">{i&&!first?'Välj spelare 1 först':'Välj spelare'}</option>
              {options.map(p=><option key={p.id} value={p.id}>{p.label}</option>)}
            </select>
          </label>)}
          <button type="button" className="primary-button" onClick={toggle} disabled={saving||!partners.some(p=>p.id===pair[1])}>
            {saving?'Sparar…':'Öppna för valt par'}
          </button>
        </div>
        <p>Här visas bara par som kan se varandra och som behöver en egen inbjudan till Simhäng.</p>
      </details>}
    {error&&<p role="alert">{error} <button type="button" className="text-button" onClick={()=>load(n=>n+1)}>Hämta igen</button></p>}
  </section>
}
