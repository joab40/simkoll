import React, { useEffect, useRef, useState } from 'react'
import { evaluationForms, evaluationQuestions, evaluationRoles, evaluationTemplate, minimumAnswers } from '../shared/evaluation.js'
import { evaluationDate, loadEvaluation } from './evaluation-request.js'
import { EvaluationDialog } from './evaluation-survey.jsx'

const original={title:'Hur fungerade Simkoll för dig?',forms:evaluationForms()}
const plusDays=(day,n)=>new Date(Date.parse(day)+n*86400000).toISOString().slice(0,10)
const key=p=>p.role+':'+p.id
const roles=Object.entries(evaluationRoles)

function Questions({template,set,disabled}) {
  const [role,switchRole]=useState('swimmer')
  const [preview,show]=useState(null)
  const {title,forms}=template
  const revised=roles.reduce((n,[k])=>n+forms[k].filter((s,i)=>s!==original.forms[k][i]).length,0)
  function edit(index,text) {
    set({title,forms:{...forms,[role]:forms[role].map((s,i)=>i===index?text:s)}})
  }
  return <fieldset disabled={disabled}>
    <label>Namn på omgången
      <input type="text" value={title} onChange={e=>set({title:e.target.value,forms})} maxLength={80} required/>
    </label>
    <p>Namnet visas på inbjudan och i styrelserapporten. Undvik personnamn.</p>
    <details className="ev-wording">
      <summary>Granska och rätta frågor <span>{revised===1?'1 ändrad':revised?revised+' ändrade':'Standardfrågor'}</span></summary>
      <p>Rätta formuleringar före utskicket. Behåll frågans innebörd så att skalan, följdfrågorna och rapporten stämmer. Båda rollerna har egna texter.</p>
      <div className="ev-actions">{roles.map(([id,label])=><button type="button" className="ev-btn" key={id}
        aria-pressed={role===id} onClick={()=>switchRole(id)}>{label}</button>)}</div>
      <div className="ev-text-list" key={role}>{evaluationQuestions(role).map((q,i)=><div key={q.id}>
        <label>{q.id}. {q.scale?'Påstående · 1–5':q.multiple?'Flerval':q.options?'Ett svar':'Fritext'}
          <textarea rows={2} maxLength={240} value={forms[role][i]} onChange={e=>edit(i,e.target.value)} required/>
        </label>
        {q.options && !q.scale && <small>{q.options.join(' · ')}</small>}
        {q.text!==forms[role][i] && <button className="ev-link" type="button" onClick={()=>edit(i,q.text)}>Återställ fråga {q.id}</button>}
      </div>)}</div>
    </details>
    <div className="ev-actions">{roles.map(([id,label])=><button type="button" key={id} className="ev-btn"
      disabled={!evaluationTemplate(template)} onClick={()=>show(id)}>Prova som {label.toLowerCase()}</button>)}</div>
    {preview && <EvaluationDialog preview invitation={{role:preview,title,questions:forms[preview]}} onDismiss={()=>show(null)}/>}
  </fieldset>
}

function People({role,people,groups,selection,choose}) {
  const [query,search]=useState('')
  const [team,filter]=useState('')
  const groupName=id=>groups.find(g=>g.id===id)?.name||id
  const list=people.filter(p=>p.role===role)
  const filtered=list.filter(p=>(!team||p.groupId===team)&&p.name.toLocaleLowerCase('sv-SE').includes(query.trim().toLocaleLowerCase('sv-SE')))
  const all=filtered.length>0 && filtered.every(p=>selection.has(key(p)))
  function toggle(batch,checked) {
    const next=new Set(selection)
    for (const p of batch) checked?next.add(key(p)):next.delete(key(p))
    choose(next)
  }
  return <section className="ev-people">
    <div className="ev-line"><h4>{evaluationRoles[role]||'Testkonton'}</h4>
      <strong>{list.filter(p=>selection.has(key(p))).length} av {list.length} valda</strong></div>
    {list.length===0 ? <p>{role==='test'?'Här visas aktiva testprofiler och din egen kopplade simmarprofil. Kontrollera kopplingen under Mitt tränarkonto.':'Inga aktiva konton.'}</p> : <>
      {(role==='swimmer'||list.length>6) && <div className="ev-filters">
        <input type="search" aria-label={'Sök bland '+(evaluationRoles[role]||'testkonton').toLowerCase()} placeholder="Sök på namn" value={query} onChange={e=>search(e.target.value)}/>
        {role==='swimmer' && <select aria-label="Filtrera simmare på grupp" value={team} onChange={e=>filter(e.target.value)}>
          <option value="">Alla grupper</option>{groups.filter(g=>list.some(p=>p.groupId===g.id)).map(g=><option key={g.id} value={g.id}>{g.name}</option>)}
        </select>}
      </div>}
      {role!=='test' && <div className="ev-line"><label className="ev-check ev-check-all">
        <input type="checkbox" checked={all} disabled={!filtered.length} onChange={e=>toggle(filtered,e.target.checked)}/>Välj alla som visas ({filtered.length})
      </label>
        {list.some(p=>selection.has(key(p))) && <button className="ev-link" type="button" onClick={()=>toggle(list,false)}>Avmarkera alla {evaluationRoles[role].toLowerCase()}</button>}
      </div>}
      <div className="ev-roster">{filtered.map(p=><label key={p.id} className="ev-check">
        <input type="checkbox" checked={selection.has(key(p))} onChange={e=>toggle([p],e.target.checked)}/>
        <span>{p.name}{p.groupId && <small>{groupName(p.groupId)}</small>}</span>
        {p.testingUntil && <small>Kort till {evaluationDate(p.testingUntil)}</small>}
      </label>)}
      {!filtered.length && <p>Inga träffar.</p>}</div>
    </>}
  </section>
}

export default function Delivery({state,code,source,testing,busy,save,cancel,error}) {
  const {today,rounds,groups}=state
  const [people,setPeople]=useState(null)
  const [failure,setFailure]=useState('')
  const [selection,choose]=useState(new Set())
  const [template,set]=useState(source?{title:source.title||original.title,forms:source.forms||original.forms}:state.template||original)
  const [wordingSource,pickSource]=useState(source?.forms?source.id:!source&&state.template?'draft':'original')
  const sources=[
    {id:'original',label:'Standardfrågor',template:original},
    ...(state.template?[{id:'draft',label:'Mitt sparade utkast',template:state.template}]:[]),
    ...rounds.filter(r=>r.forms).map(r=>({id:r.id,label:'#'+r.seq+' · '+r.title,template:{title:r.title,forms:r.forms}})),
  ]
  const [dates,update]=useState({from:source?.from||'',to:source?.to||today,until:plusDays(today,9)})
  const [usage,include]=useState(false)
  const [review,check]=useState(false)
  const [confirm,approve]=useState(false)
  const heading=useRef(null)
  useEffect(()=>{
    let current=true
    loadEvaluation(code,'recipients',source?.id).then(({people})=>{
      if(!current)return
      setPeople(people)
      choose(new Set(people.filter(p=>p.selected).map(key)))
    }).catch(e=>{if(current)setFailure(e.message)})
    return ()=>{current=false}
  },[code,source?.id])
  useEffect(()=>{heading.current?.focus({preventScroll:true});heading.current?.scrollIntoView({block:'nearest'})},[review])
  const picked=(people||[]).filter(p=>selection.has(key(p)))
  const targets=Object.fromEntries(roles.map(([role])=>[role,picked.filter(p=>p.role===role).map(p=>p.id)]))
  const counts=targets.swimmer.length+' simmare · '+targets.coach.length+' tränare'
  const tooMany=testing?selection.size>300:roles.some(([role])=>targets[role].length>300)
  const enough=selection.size>0 && !tooMany && (testing || roles.every(([role])=>!targets[role].length||
    targets[role].length>=minimumAnswers[role]))
  const valid=evaluationTemplate(template)
  const fields=[['from','Testperiod från',undefined,today],['to','Testperiod till',dates.from,today],['until','Sista svarsdag',today,plusDays(today,90)]]
  const ids=picked.map(p=>p.id)
  const active=picked.filter(p=>p.testingUntil).map(p=>p.id)
  const action=testing?'send-test':'open-selected'
  function send() {
    if (!confirm || !enough || !valid || busy) return
    save(action,testing?{...valid,ids,confirm:true}:
      {...valid,targets,...dates,usage:usage&&!!targets.swimmer.length,id:rounds[0]?.id??null,confirm:true})
  }
  return <section className="ev-panel ev-launch ev-delivery">
    <div className="ev-line"><span className="ev-label">{testing?'Testläge · Ingen rapport':source?'Ny omgång från #'+source.seq:'Ny omgång · Inbjudan i Simkoll'}</span>
      <button className="ev-link" type="button" disabled={busy} onClick={cancel}>Avbryt</button></div>
    <h3 ref={heading} tabIndex={-1}>{review?'Kontrollera utskicket':testing?'Testa i simmarvyn':'Välj mottagare'}</h3>
    {failure && <p role="alert">{failure}</p>}
    {!people&&!failure && <p role="status">Hämtar mottagare…</p>}
    {people && !review && <form onSubmit={e=>{e.preventDefault();if(enough&&valid&&!busy)check(true)}}>
      <p>{testing?'Testkortet ligger kvar i sju dagar. Du kan svara flera gånger utan att påverka någon rapport. Testutskicket sparar också dina frågor som utkast.':
        'Bara de du markerar får ett kort med en viktig notis i Simkoll. Varje person kan svara en gång i den här omgången.'}</p>
      {source && <p className="ev-warning">Frågorna och perioden är kopierade. {source.forms?
        'Kontrollera urvalet. '+people.filter(p=>p.selected).length+' av '+(source.swimmer.total+source.coach.total)+' tidigare mottagare kan väljas igen.':'Kodlappar saknar mottagarlista. Välj deltagare nedan.'} Den gamla rapporten finns kvar.</p>}
      {sources.length>1 && <label>Hämta namn och frågor från
        <select value={wordingSource} disabled={busy} onChange={e=>{
          const next=sources.find(item=>item.id===e.target.value)
          if (next) {pickSource(next.id);set(next.template)}
        }}>
          {sources.map(item=><option key={item.id} value={item.id}>{item.label}</option>)}
        </select>
        <small>Byter du mall ersätts dina ändringar här. Mottagare och datum behålls.</small>
      </label>}
      <Questions template={template} set={set} disabled={busy}/>
      {!valid && <p role="alert">Fyll i namn och alla frågor för båda rollerna.</p>}
      <fieldset disabled={busy}>
        {!testing && <div className="ev-dates">{fields.map(([id,label,min,max])=><label key={id}>{label}
          <input type="date" required min={min} max={max} value={dates[id]} onChange={e=>update({...dates,[id]:e.target.value})}/></label>)}</div>}
        {(testing?['test']:Object.keys(evaluationRoles)).map(role=><People key={role} role={role} people={people} groups={groups} selection={selection} choose={choose}/>)}
        {!testing && <>
          <p>Välj minst fem simmare eller minst tre tränare. Du kan bjuda in båda rollerna om varje roll når sin gräns.</p>
          {!!targets.swimmer.length && <label className="ev-check"><input type="checkbox" checked={usage} onChange={e=>include(e.target.checked)}/>
            Ta med samlad användningsstatistik för alla valda simmare under perioden</label>}
        </>}
        {tooMany && <p role="alert">Välj högst 300 konton per roll.</p>}
        <div className="ev-line ev-total"><strong>{testing?(selection.size===1?'1 valt testkonto':selection.size+' valda testkonton'):counts}</strong>
          <button type="submit" className="ev-cta" disabled={!enough||!valid}>Granska utskick →</button></div>
        <div className="ev-actions">
          <button className="ev-btn" type="button" disabled={!valid} onClick={()=>save('save-template',valid)}>Spara frågorna som utkast</button>
          {testing && !!active.length && <button className="ev-btn ev-danger" type="button"
            onClick={()=>save('stop-test',{ids:active,confirm:true})}>Ta bort valda testkort ({active.length})</button>}
        </div>
      </fieldset>
    </form>}
    {review && <>
      <h4>{template.title}</h4>
      <p>{testing?'Testkort i sju dagar. Inga svar sparas.':
        counts+' · Svara senast '+evaluationDate(dates.until)}</p>
      {!testing && <p>Perioden gäller {evaluationDate(dates.from)} – {evaluationDate(dates.to)}. {usage&&targets.swimmer.length?'Samlad användning ingår.':'Enbart enkätsvar.'} Frågorna låses vid utskick.</p>}
      <div className="ev-review-list">{picked.map(p=><span key={key(p)}>{p.name} · {groups.find(g=>g.id===p.groupId)?.name||evaluationRoles[p.role]||'Testkonto'}</span>)}</div>
      <label className="ev-check ev-warning">
        <input type="checkbox" disabled={busy} checked={confirm} onChange={e=>approve(e.target.checked)}/>
        {testing?'Visa testkortet på valda testkonton. Den skarpa enkäten påverkas inte.':'Jag vill öppna en ny enkät nu och visa en viktig notis för de valda mottagarna.'}
      </label>
      <div className="ev-actions">
        <button type="button" className="ev-btn" disabled={busy} onClick={()=>{approve(false);check(false)}}>Tillbaka</button>
        <button type="button" className="ev-cta" disabled={busy||!confirm} onClick={send}>{busy?'Sparar…':testing?'Skicka test':'Öppna och bjud in'}</button>
      </div>
    </>}
    {error && <p role="alert">{error}</p>}
  </section>
}
