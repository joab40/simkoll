import { CoachTitle } from './module-help.jsx'
import React, { useState } from 'react'
import { ClassPicker, QualEvent, useQualifications } from './qualification-cards.jsx'
import { formatTrainingTime } from '../shared/swim-times.js'
import { checkedMeet } from '../shared/qualifications.js'

const empty = {title:'',season:new Date().getFullYear(),starts:'',ends:'',standards:[]}
const row = {category:'',event:'',pool:25,time:''}
function previousDay(value) {
  if (!value) return ''
  return new Date(Date.parse(value)-86400000).toISOString().slice(0,10)
}

function Editor({api,cancel,select}) {
  const [draft,setDraft] = useState(empty)
  const [deadline,setDeadline] = useState('')
  const [loading,setLoading] = useState(false)
  const [error,setError] = useState('')
  const [reviewed,setReviewed] = useState(false)
  const [filter,setFilter] = useState('')
  const busy = loading || api.pending
  const {standards,annual,season} = draft
  const categories = [...new Set(standards.map(s=>s.category).filter(Boolean))]
  const relays = standards.filter(s=>s.event.includes('×') || /x/i.test(s.event)).length
  const starts = annual ? (season-1)+'-01-01' : draft.starts
  const ends = annual ? previousDay(deadline) : draft.ends
  const update = changes => { setReviewed(false); setError(''); setDraft({...draft,...changes}) }
  async function read(file) {
    if (!file) return
    setLoading(true)
    setError('')
    try {
      const {readQualificationPdf} = await import('./qualification-pdf.js')
      const parsed = await readQualificationPdf(file)
      setDeadline('')
      setFilter('')
      update({...empty,...parsed,first:parsed.season})
    } catch { setError('PDF-tabellen kunde inte läsas säkert. Använd en USM-tabell med text eller lägg till tider manuellt.') }
    finally { setLoading(false) }
  }
  function submit(e) {
    e.preventDefault()
    const meet = {...draft,starts,ends}
    try { checkedMeet(meet) } catch(err) { setFilter(''); setError(err.message); return }
    api.save('create',{meet,reviewed},result=>select(result.id))
  }
  return <form className="qual-card qual-editor" onSubmit={submit}>
    <h2>Ny kvaltävling</h2>
    <p>Läs in en PDF med samma tabellformat som USM eller lägg till kvaltider manuellt. PDF-filen läses på din enhet.</p>
    <fieldset disabled={busy}>
      <label className="qual-upload">Kvaltider i PDF
        <input type="file" accept=".pdf,application/pdf" onChange={e=>{
          const file=e.target.files[0]
          e.target.value=''
          if (file && (!standards.length || window.confirm('Ersätt det pågående utkastet med PDF-filen?'))) read(file)
        }}/>
      </label>
      {loading && <p role="status">Läser tabellens klasser, banlängder och tider…</p>}
      <div className="qual-fields">
        <label>Tävling<input required maxLength={120} value={draft.title} placeholder="USM (50 m)" onChange={e=>update({title:e.target.value})}/></label>
        <label>Tävlingsår<input type="number" required min={draft.first || 2000} max={draft.through || 2100} value={season || ''}
          onChange={e=>{setDeadline('');update({season:Number(e.target.value)})}}/></label>
        {annual ? <label>Sista ordinarie anmälningsdag<input required type="date" value={deadline} min={season+'-01-01'} max={season+'-12-31'}
          onChange={e=>{setDeadline(e.target.value);setReviewed(false);setError('')}}/></label>
          : <><label>Kval från<input type="date" value={starts} required onChange={e=>update({starts:e.target.value})}/></label>
            <label>Kval till och med<input type="date" value={ends} required onChange={e=>update({ends:e.target.value})}/></label></>}
      </div>
      {annual && <p>Kvalperiod <b>{starts} – {ends || 'dagen före sista ordinarie anmälningsdag'}</b></p>}
      <h3>Granska kvaltider</h3>
      <small>{standards.length-relays} individuella tider · {relays} lagkappstider. Lagkapper visas separat som referens.</small>
      {!!standards.length && <select aria-label="Granska klass" value={filter} onChange={e=>setFilter(e.target.value)}>
        <option value="">Alla klasser</option>{categories.map(c=><option key={c}>{c}</option>)}
      </select>}
      <div className="qual-table" key={standards.length}>
        {standards.map((s,i)=>{
          if (filter && s.category!==filter) return null
          const change = patch=>update({standards:standards.map((item,k)=>k===i?{...item,...patch}:item)})
          return <div key={i} className="qual-row">
            <label>Klass<input value={s.category} maxLength={60} placeholder="Flickor 13-14 år" onChange={e=>{setFilter('');change({category:e.target.value})}}/></label>
            <label>Gren<input value={s.event} placeholder="100 m frisim" onChange={e=>change({event:e.target.value})}/></label>
            <label>Kvalbana<select value={s.pool} onChange={e=>change({pool:Number(e.target.value)})}><option value="25">25 m</option><option value="50">50 m</option></select></label>
            <label>Kvaltid<input value={s.time} placeholder="1:02,35" onChange={e=>change({time:e.target.value})}/></label>
            <button type="button" className="text-button" aria-label={'Ta bort rad '+(i+1)} onClick={()=>update({standards:standards.filter((_,k)=>k!==i)})}>Ta bort</button>
          </div>
        })}
      </div>
      <button type="button" className="secondary-button" onClick={()=>update({standards:[{...row,category:filter},...standards]})}>+ Lägg till kvaltid</button>
      <label className="qual-check"><input type="checkbox" checked={reviewed} onChange={e=>setReviewed(e.target.checked)}/>Jag har kontrollerat klasser, tider och kvalperiod mot tävlingsunderlaget.</label>
    </fieldset>
    {error && <p role="alert">{error}</p>}
    {api.feedback}
    <div className="qual-bar">
      <button type="button" className="text-button" disabled={busy} onClick={cancel}>Avbryt</button>
      <button type="submit" className="primary-button" disabled={!reviewed || busy || !standards.length} aria-busy={api.pending}>Spara för tränarna</button>
    </div>
  </form>
}

function Board({profiles,api}) {
  const {meet,links,meets,historyStatus} = api.data
  const [search,setSearch] = useState('')
  const [filter,setFilter] = useState('all')
  const [event,setEvent] = useState('')
  const summary = meets.find(m=>m.id===meet.id)
  const byId = new Map(links.map(l=>[l.profile_id,l]))
  const people = profiles.filter(p=>p.displayName.toLowerCase().includes(search.trim().toLowerCase())).map(profile=>{
    const link = byId.get(profile.id)
    const events = (link?.events || []).filter(e=>!event || e.event===event)
    return {profile,link,events,qualified:events.filter(e=>e.status==='qualified'),near:events.filter(e=>e.status==='near')}
  })
  const races = [...new Set(meet.standards.filter(s=>!s.event.includes('×')).map(s=>s.event))]
  const shown = people.filter(p=>filter==='unassigned' ? !p.link?.category : filter==='all' ? !event || p.events.length : p[filter].length)
  const classes = [...new Set(meet.standards.map(s=>s.category))]
  return <>
    {historyStatus && historyStatus !== 'checked' && <div className="qual-history-warning" role="status">
      <strong>{historyStatus === 'partial' ? 'Hämtningen från Tempus blev ofullständig.' : 'Gruppens lopphistorik behöver kontrolleras.'}</strong>
      <span>Kvaltider kan saknas. Hämta alla lopp i Tävlingsresultat och uppdatera sedan Kvalkollen.</span>
    </div>}
    <div className="qual-stats">
      <div><small>Kvalade simmare</small><strong>{people.filter(p=>p.qualified.length).length}</strong></div>
      <div><small>Kvalade starter</small><strong>{people.reduce((n,p)=>n+p.qualified.length,0)}</strong></div>
      <div><small>Nära kval · högst 3 % kvar</small><strong>{people.filter(p=>p.near.length).length}</strong></div>
    </div>
    <section className="qual-card">
      <h2>Simmare i valda grupper</h2>
      <small>PB visar bästa sparade Tempus-tid genom åren. Bara periodbästat räknas för kval. Öppna en gren för att jämföra tiderna per bassänglängd.</small>
      <small>Auto använder födelseår och tävlingsklass från Tempus för tävlingsåret. Saknas en träff? Hämta Tempus-data under Tävlingsresultat eller välj klass själv. Välj Ingen klass för att avstå.</small>
      <div className="qual-fields">
        <label>Simmare<input type="search" value={search} onChange={e=>setSearch(e.target.value)} placeholder="Sök på namn"/></label>
        <label>Gren<select value={event} onChange={e=>setEvent(e.target.value)}><option value="">Alla grenar</option>{races.map(r=><option key={r}>{r}</option>)}</select></label>
        <label>Status<select value={filter} onChange={e=>setFilter(e.target.value)}>
          <option value="all">Alla simmare</option><option value="qualified">Kvalade</option>
          <option value="near">Nära kval</option><option value="unassigned">Saknar klass</option>
        </select></label>
      </div>
      {!shown.length && <p>Inga simmare matchar urvalet.</p>}
      {shown.map(({profile,link,events,qualified,near})=><article key={profile.id} className="qual-person">
        <div className="qual-bar">
          <div><b>{profile.displayName}</b><small>{link?.visible?'Visas för simmaren':'Endast tränare'}{!profile.tempusId && ' · Saknar Tempus-ID'}</small></div>
          <ClassPicker profile={profile} meet={summary} link={link} api={api}/>
        </div>
        {link?.category && <details open={filter!=='all' || !!event}>
          <summary>{qualified.length} {qualified.length===1?'kvalad':'kvalade'} · {near.length} nära · {events.length} {events.length===1?'gren':'grenar'}</summary>
          {events.filter(e=>filter==='all' || filter===e.status).map(e=><QualEvent key={e.event} item={e} meet={meet}/>)}
        </details>}
      </article>)}
      <small>Visa kval för en simmare under Simmare → Profilinställningar → Kvalkollen. En klarad kvaltid är ingen tävlingsanmälan.</small>
    </section>
    <details className="qual-card"><summary>Kvaltabell och lagkapper</summary>
      {classes.map(c=><details key={c}><summary>{c}{!summary.classes.includes(c) && ' · Lagkapper'}</summary>
        {meet.standards.filter(s=>s.category===c).map(s=><div className="qual-bar" key={s.event+s.pool}><span>{s.event} · {s.pool} m bana</span><b>{formatTrainingTime(s.time)}</b></div>)}
      </details>)}
    </details>
  </>
}

export default function Qualifications({code,profiles}) {
  const [id,setId] = useState('')
  const [edit,setEdit] = useState(false)
  const api = useQualifications(code,id?'&meetId='+id:'')
  const {meet,meets,lead} = api.data || {}
  function select(next) {
    setEdit(false)
    if (next===id) api.refresh()
    else setId(next)
  }
  return <section className="qual-panel">
    <div className="coach-module-heading qual-bar">
      <div><CoachTitle moduleKey="qualifications" /></div>
      {lead && !edit && <button className="primary-button" disabled={api.pending} onClick={()=>setEdit(true)}>+ Ny kvaltävling</button>}
    </div>
    {edit ? <Editor api={api} cancel={()=>setEdit(false)} select={select}/> : <>
      {api.feedback}
      {!api.data && id && <button className="secondary-button" onClick={()=>select('')}>Visa alla tävlingar</button>}
      {api.data && !meet && <div className="qual-card"><h2>Följ vägen till mästerskapet</h2>
        <p>{lead?'Börja med en PDF eller skriv in tiderna. Kvalkollen väljer klass automatiskt när uppgifterna från Tempus matchar en enda klass.':'En huvudtränare eller superadmin kan lägga in den första kvaltävlingen.'}</p>
        <small>Du väljer separat vilka simmare som får se sina kval.</small></div>}
      {meet && <><div className="qual-bar">
        <label>Tävling<select value={meet.id} disabled={api.pending} onChange={e=>select(e.target.value)}>
          {meets.map(m=><option value={m.id} key={m.id}>{m.title} · {m.season}</option>)}
        </select></label>
        <small>Kvalperiod {meet.starts} – {meet.ends}</small>
        <button className="secondary-button" disabled={api.pending} onClick={api.refresh}>Uppdatera</button>
      </div>
        <Board key={meet.id} profiles={profiles} api={api}/>
        {lead && <button className="text-button danger" disabled={api.pending} onClick={()=>{
          if (window.confirm('Ta bort '+meet.title+' '+meet.season+' med alla klassval från tränare och simmare?')) api.save('delete',{meetId:meet.id},()=>select(''))
        }}>Ta bort kvaltävlingen</button>}
      </>}
    </>}
  </section>
}
