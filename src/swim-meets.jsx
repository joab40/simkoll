import ModuleHelp from './module-help.jsx'
import React,{useEffect,useState} from 'react'
import { CompetitionLicense } from './competition-license.jsx'
import { relayChanges } from '../shared/relay-changes.js'
import { apiRequest } from './api-request.js'
import { readEntries,nameKey } from './tempus-entries.js'
import { meetDate,legName,teamLabel } from './swim-meet-card.jsx'
import { prepareImage,encodeImage } from './coach-info-images.jsx'

const post=(code,action,data={})=>apiRequest('/api/profiles',code,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'swim-meet-'+action,...data})})
const uniqueName=(roster,name)=>{
  const key=nameKey(name)
  const matches=key && roster.filter(p=>nameKey(p.name)===key)
  return matches.length===1 ? matches[0].id : ''
}
const person=(roster,id)=>roster.find(p=>p.id===id)?.name || 'Ej kopplad'
const group=p=>p.group?.replaceAll('_',' ') || 'Utan grupp'
const byLeg=(a,b)=>a.leg-b.leg
function ProfileSelect({label,roster,value,onChange,placeholder='Välj simmare'}){
  return <select aria-label={label} value={value} onChange={e=>onChange(e.target.value)}>
    <option value="">{placeholder}</option>
    {roster.map(p=><option key={p.id} value={p.id}>{p.name} · {group(p)}</option>)}
  </select>
}
function Metadata({meta,set}){
  return <div className="meet-fields">{[['title','Tävling'],['city','Ort'],['start','Första dag'],['end','Sista dag']].map(([key,title])=>
    <label key={key}>{title}<input type={['start','end'].includes(key)?'date':'text'} value={meta[key]} onChange={e=>set({...meta,[key]:e.target.value})}/></label>)}</div>
}
const matchReason={
  invalid:'Licens saknas eller är ogiltig i filen',
  missing:'Ingen sparad licens matchar numret',
  pending:'Licensförslaget väntar på godkännande',
  inactive:'Profilen är inaktiv, ej godkänd eller en testprofil',
  group:'Aktivera Simtävlingar för simmarens grupp',
  unverified:'Sparad licens behöver kontrolleras',
}
const matchLicenses=(code,swimmers)=>post(code,'match',{licenses:swimmers.map(p=>p.license)})

function Entries({initial,save,code,run}){
  const [match,setMatch]=useState(initial.match)
  const {roster}=match
  const [manual,setManual]=useState({})
  const ids=match.ids.map((id,i)=>Object.hasOwn(manual,i)?manual[i]:id)
  const refresh=()=>run(async()=>{
    setReview(false)
    const result=await matchLicenses(code,initial.swimmers)
    setManual(prev=>Object.fromEntries(Object.entries(prev).filter(([,id])=>!id || result.roster.some(p=>p.id===id))))
    setMatch(result)
  })
  const [meta,setMeta]=useState(initial.meta)
  const [review,setReview]=useState(false)
  const [missing,setMissing]=useState(false)
  const {swimmers}=initial
  const starts=swimmers.flatMap((p,i)=>ids[i] ? p.starts.map(s=>({...s,profileId:ids[i]})):[])
  const relays=starts.filter(s=>s.team)
  const linked=ids.filter(Boolean).length
  const duplicate=new Set(ids.filter(Boolean)).size!==linked
  const ready=linked>0 && !duplicate && review && meta.title.trim() && meta.start && meta.end>=meta.start
  return <>
    <div><p className="eyebrow">Tempus · {meta.source.toUpperCase()}</p><h3>Kontrollera importen</h3></div>
    <Metadata meta={meta} set={setMeta}/>
    <p>{meta.source==='pdf'?'PDF saknar licenser och passindelning. Kontrollera sista tävlingsdag och alla namnförslag.':'Automatisk koppling kräver en kontrollerad licens. Välj profil manuellt om koppling saknas.'} Importen omfattar alla grupper där modulen är aktiv.</p>
    {initial.emptyTeams>0 && <p role="alert">{initial.emptyTeams} lag saknar sträckordning i filen och tas inte med.</p>}
    <div className="meet-stats"><b>{linked} av {ids.length} kopplade</b><span>{starts.length-relays.length} {starts.length-relays.length===1?'individuell start':'individuella starter'}</span><span>{relays.length} sträckor</span></div>
    {meta.source==='lef' && <div className="meet-actions">
      <small>Manuella val behålls när du kontrollerar på nytt.</small>
      <button className="secondary-button" onClick={refresh}>Kontrollera licenser igen</button>
    </div>}
    <label className="meet-check"><input type="checkbox" checked={missing} onChange={e=>setMissing(e.target.checked)}/>Visa bara okopplade ({ids.length-linked})</label>
    <div className="meet-list">{swimmers.map((p,i)=>missing && ids[i]?null:
      <div className="meet-line meet-link" key={i}>
        <details><summary>{p.name} · {p.starts.length}</summary>
          {p.license && <small>Licens i filen · {p.license}</small>}
          {p.starts.map((s,k)=><small key={k}>#{s.no} {meta.events.find(e=>e.no===s.no)?.label} {s.team && ' · '+teamLabel(s.team)+' / '+s.leg} {s.time}</small>)}
        </details>
        <span>{Object.hasOwn(manual,i)?(ids[i]?'Manuellt':'Utelämnas'):ids[i]?(meta.source==='pdf'?'Namnförslag':'Licens'):matchReason[match.issues?.[i]?.reason] || 'Utelämnas'}</span>
        <ProfileSelect label={p.name} roster={roster} value={ids[i]} placeholder="Ingen koppling" onChange={value=>{
          const next={...manual,[i]:value}
          if(value===match.ids[i])delete next[i]
          setManual(next);setReview(false)
        }}/>
        {match.issues?.[i]?.reviewId && !ids[i] && <CompetitionLicense code={code} profileId={match.issues[i].reviewId}
          heading={'Kontrollera licens för '+person(roster,match.issues[i].reviewId)} onSaved={refresh} />}
      </div>)}</div>
    {duplicate && <p role="alert">En profil är vald för flera personer. Kontrollera kopplingarna.</p>}
    <label className="meet-check"><input type="checkbox" checked={review} onChange={e=>setReview(e.target.checked)}/>Jag har granskat kopplingarna. {ids.length-linked} okopplade simmare lämnas utanför.</label>
    <button className="primary-button" disabled={!ready} onClick={()=>save('publish',{meta,starts})}>Publicera {starts.length} starter</button>
  </>
}

function RelayEditor({meet,starts,roster,save,code,aiEnabled,run}){
  const manual=!meet
  const [meta,setMeta]=useState({title:'',city:'',start:'',end:'',course:'',source:'manual'})
  const events=meet?.events.filter(e=>e.legs>1) || []
  const [teams,setTeams]=useState([])
  const [image,setImage]=useState('')
  const [confirmed,setConfirmed]=useState(false)
  const [reviewed,setReviewed]=useState(false)
  function draft(t={}){
    const event=events.find(e=>e.no===t.no)
    const names=t.names || []
    const custom=manual || !events.length
    return {custom,no:custom || event ? t.no || '' : '',team:(t.team || '').replace(/^lag\s*(\d+)$/i,'$1'),label:event?.label || t.label || '',legs:event?.legs || Math.max(names.length,4),
      names,ids:names.map(n=>uniqueName(roster.filter(p=>p.ai),n)),warning:t.warning || '',original:t.no || ''}
  }
  function change(index,patch){
    setReviewed(false)
    setTeams(teams.map((t,i)=>i===index?{...t,...patch}:t))
  }
  const slots=t=>Array.from({length:t.legs},(_,i)=>({no:t.no,team:t.team.trim(),leg:i+1,profileId:t.ids[i] || '',time:'',pool:''}))
  const next=teams.flatMap(slots)
  const sameTeam=(s,t)=>s.no===t.no && s.team===t.team.trim()
  const changed=relayChanges(starts,next)
  const old=starts.filter(s=>s.team && teams.some(t=>sameTeam(s,t)))
  const removed=old.filter(s=>!next.some(n=>n.no===s.no && n.profileId===s.profileId))
  const other=starts.filter(s=>!old.includes(s))
  const duplicates=next.some((s,i)=>s.profileId && [...other,...next.slice(0,i)].some(n=>s.no===n.no && s.profileId===n.profileId))
  const valid=teams.length && !duplicates && teams.every(t=>t.no && t.team.trim() && t.label.trim() && t.legs>=2 && t.legs<=20
    && !(t.custom && meet?.events.some(e=>e.no===t.no)) && teams.filter(n=>sameTeam(n,t)).length===1 && !teams.some(n=>t.no===n.no && (t.legs!==n.legs || t.label!==n.label))) && next.every(s=>s.profileId)
  const ai=aiEnabled && roster.some(p=>p.ai)
  function publish(){
    const program=Array.from(new Map(teams.filter(t=>t.custom).map(({no,label,legs})=>[no,{no,label,legs,session:'',day:''}])).values())
    if(manual){
      save('publish',{meta:{...meta,events:program},starts:next})
    }else save('update',{id:meet.id,revision:meet.revision,starts:next,addEvents:program})
  }
  return <>
    <div><p className="eyebrow">Lagkapp</p><h3>{meet?.title || 'Ny tävling med enbart lagkapper'}</h3></div>
    {manual && <Metadata meta={meta} set={setMeta}/>}
    <p>Välj en bild eller fyll i sträckorna själv. Granska alla namn i modulens grupper. {meet && 'Bara de lag du anger här ersätts. Vid byte mellan lag ändrar du båda samtidigt.'}</p>
    <div className="meet-photo">
      <label>Bild på uppställningen<input type="file" accept="image/*" onChange={e=>{
        const file=e.target.files[0];e.target.value=''
        if(file)run(async()=>{setImage(await encodeImage(await prepareImage(file)));setConfirmed(false);setReviewed(false)})
      }}/></label>
      {image && <>
        <img src={image} alt="Underlag för laguppställningen"/>
        {ai ? <>
          <p>Endast bilden skickas till OpenAI. Beskär bort licenser och andra uppgifter. Du kan också använda bilden som stöd utan att skicka den.</p>
          <details><summary>Kontrollera vilka som godkänt AI</summary>{roster.filter(p=>p.ai).map(p=><small key={p.id}>{p.name} · {group(p)}</small>)}</details>
          <label className="meet-check"><input type="checkbox" checked={confirmed} onChange={e=>setConfirmed(e.target.checked)}/>Bilden innehåller bara laguppställningen och namn med godkännande för AI.</label>
          <button className="secondary-button" disabled={!confirmed} onClick={()=>run(async()=>{
            if(teams.length && !window.confirm('Ersätt utkastet med förslag från bilden?'))return
            const result=await post(code,'read',{image,confirmed})
            setTeams(result.teams.map(draft));setReviewed(false)
          })}>Läs av med AI</button>
        </>:<small>AI är avstängt eller godkännanden saknas. Fyll i laget nedan.</small>}
      </>}
    </div>
    {teams.map((t,i)=>{
      const edit=patch=>change(i,patch)
      const existing=starts.filter(s=>s.team && s.no===t.no)
      const previous=existing.filter(s=>sameTeam(s,t)).sort(byLeg)
      return <section className="meet-team" key={i}>
        <div className="meet-actions"><strong>Uppställning {i+1}</strong><button className="back-button" onClick={()=>{setTeams(teams.filter((_,k)=>i!==k));setReviewed(false)}}>Ta bort ur utkast</button></div>
        {t.warning && <p role="alert">{t.warning}</p>}
        {t.original && <small>Avläst gren {t.original}</small>}
        <div className="meet-fields">
          {t.custom ? <>
            <label>Grennummer<input type="number" min="1" value={t.no} onChange={e=>edit({no:Number(e.target.value) || ''})}/></label>
            <label>Gren<input placeholder="4×100 m medley" value={t.label} onChange={e=>edit({label:e.target.value})}/></label>
            <label>Sträckor<input type="number" min="2" max="20" value={t.legs} onChange={e=>edit({legs:Math.min(20,Math.max(0,Math.floor(Number(e.target.value))))})}/></label>
          </>:<label>Gren<select value={t.no} onChange={e=>{
            if(e.target.value==='new')return edit({custom:true,no:t.original,label:'',team:''})
            const event=events.find(v=>v.no===Number(e.target.value))
            if(event)edit({no:event.no,label:event.label,legs:event.legs,team:'',ids:t.names.map(n=>uniqueName(roster.filter(p=>p.ai),n))})
          }}><option disabled value="">Välj gren</option>{events.map(e=><option key={e.no} value={e.no}>#{e.no} {e.label}</option>)}<option value="new">+ Ny lagkappsgren</option></select></label>}
          <label>Lagnummer eller namn<input list={'team-options-'+i} value={t.team} placeholder="1" onChange={e=>edit({team:e.target.value.replace(/^lag\s*(\d+)$/i,'$1')})}/>
            <datalist id={'team-options-'+i}>{[...new Set(existing.map(s=>s.team))].map(team=><option key={team} value={team}/>)}</datalist></label>
        </div>
        {t.custom && events.length>0 && <button className="back-button" onClick={()=>edit({custom:false,no:'',label:'',team:''})}>Välj gren från programmet</button>}
        {t.custom && meet?.events.some(e=>e.no===t.no) && <p role="alert">Grennumret används redan. Välj befintlig gren eller ange ett ledigt nummer.</p>}
        {existing.length>0 && <div className="meet-actions">Välj befintligt lag
          {[...new Set(existing.map(s=>s.team))].map(team=><button key={team} className="secondary-button" onClick={()=>edit({team})}>{teamLabel(team)}</button>)}</div>}
        {previous.length ? <div>
          <small>Nuvarande · {previous.map(s=>s.leg+'. '+person(roster,s.profileId)).join(' · ')}</small>
          <button className="back-button" onClick={()=>edit({ids:slots(t).map(s=>previous.find(p=>p.leg===s.leg)?.profileId || '')})}>Utgå från nuvarande lag</button>
        </div>:t.no && t.team && <b>Nytt lag · {teamLabel(t.team)}</b>}
        {t.names.length>t.legs && <p role="alert">Fler namn än sträckor. Kontrollera reserver och ordning. Avläst lista · {t.names.join(', ')}</p>}
        {slots(t).map(({profileId,leg},j)=><div className="meet-line" key={j}>
          <b>{legName(t,leg)}</b><span>{t.names[j] || (t.names.length?'Kontrollera namn':'')}</span>
          <ProfileSelect label={'Sträcka '+leg} roster={roster} value={profileId} onChange={id=>{const ids=[...t.ids];ids[j]=id;edit({ids})}}/>
        </div>)}
      </section>
    })}
    <button className="secondary-button" onClick={()=>{setTeams([...teams,draft()]);setReviewed(false)}}>+ Lägg till lag</button>
    {duplicates && <p role="alert">En simmare finns redan i grenen. Vid byte mellan två lag behöver båda vara med här.</p>}
    {valid ? <>
      {removed.length>0 && <p role="alert">Förlorar sin sträcka · {removed.map(s=>person(roster,s.profileId)+' (#'+s.no+')').join(', ')}</p>}
      {meet && <small>{changed.size ? 'Ändringen berör '+changed.size+' simmare. De som har tävlingsnotiser på får en pushnotis.' : 'Uppställningen är oförändrad.'}</small>}
      <label className="meet-check"><input type="checkbox" checked={reviewed} onChange={e=>setReviewed(e.target.checked)}/>Jag har kontrollerat gren, lag och sträckordning för {teams.length} lag. Uppställningen ska gälla direkt.</label>
      <button className="primary-button" disabled={!reviewed || (meet && !changed.size)} onClick={publish}>Publicera laguppställning</button>
    </>:teams.length>0 && <small>Välj en unik kombination av gren och lag och fyll i varje sträcka.</small>}
  </>
}

export default function SwimMeets({code,profiles,aiEnabled}){
  const [data,setData]=useState(null)
  const [mode,setMode]=useState('')
  const [draft,setDraft]=useState(null)
  const [error,setError]=useState('')
  const [busy,setBusy]=useState(false)
  const [notice,setNotice]=useState('')
  const [search,setSearch]=useState('')
  const [onlyRelay,setOnlyRelay]=useState(false)
  async function run(task){
    setBusy(true);setError('');setNotice('')
    try{await task()}catch(e){setError(e.message)}
    finally{setBusy(false)}
  }
  async function load(id=''){
    const result=await apiRequest('/api/profiles?swimMeets=true&meetId='+encodeURIComponent(id),code,{retry:false})
    setData(result)
    setSearch('');setOnlyRelay(false)
  }
  useEffect(()=>{ run(()=>load()) },[code])
  function open(next){setMode(next);setError('');setNotice('');setDraft(null)}
  function save(action,body){
    run(async()=>{
      const result=await post(code,action,body)
      open('');setData(null)
      setNotice(result.unchanged?'Uppställningen är oförändrad.':action==='delete'?'Tävlingen har tagits bort.':'Publicerat. Simmarnas tävlingskort uppdateras automatiskt.')
      await load(action==='delete'?'':result.id)
    })
  }
  const {meets=[],selected,starts=[],roster=[],lead,proposals=[]}=data || {}
  const meet=meets.find(m=>m.id===selected)
  const visible=new Set(profiles.map(p=>p.id))
  const people=roster.filter(p=>visible.has(p.id) && nameKey(p.name).includes(nameKey(search)))
    .map(p=>({...p,entries:starts.filter(s=>s.profileId===p.id && (!onlyRelay || s.team))})).filter(p=>p.entries.length)
  return <>
    <header className="coach-module-heading"><h1>Simtävlingar<ModuleHelp moduleKey="meets" /></h1>
      {!mode && lead && <div className="meet-actions">
        <label className="meet-file">Importera från Tempus<input type="file" disabled={busy} accept=".lef,.pdf" onChange={e=>{
          const file=e.target.files[0];e.target.value=''
          if(file)run(async()=>{
            const {swimmers,emptyTeams,...meta}=await readEntries(file)
            const match=meta.source==='lef' ? await matchLicenses(code,swimmers) : {ids:swimmers.map(p=>uniqueName(roster,p.name)),roster}
            open('import');setDraft({swimmers,emptyTeams,meta,match:{roster,...match}})
          })
        }}/></label>
        <button className="secondary-button" disabled={busy} onClick={()=>open('manual')}>+ Ny tävling med enbart lagkapper</button>
      </div>}
      {mode && <button className="secondary-button" disabled={busy} onClick={()=>open('')}>Avbryt</button>}
    </header>
    <section className="meets-panel">
      {busy && <p className="meet-status" role="status">Arbetar…</p>}
      {notice && <p role="status">{notice}</p>}
      {data && <fieldset disabled={busy}>
        {!mode && <>
          {lead && proposals.length>0 && <details className="meet-team"><summary>Licenser att kontrollera · {proposals.length}</summary>
            {proposals.map(p=><div key={p.profile_id} className="meet-actions"><strong>{person(roster,p.profile_id)} · {p.license_code}</strong>
              <button className="secondary-button" onClick={()=>run(async()=>{
                if(!window.confirm('Har du kontrollerat numret mot klubbens underlag? Det ersätter eventuell tidigare licens.'))return
                await apiRequest('/api/profiles',code,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'set-competition-license',profileId:p.profile_id,licenseCode:p.license_code,verified:true})})
                await load(selected)
              })}>Bekräfta licens</button></div>)}
          </details>}
          {!meet ? <p>{lead?'Välj en LEF-fil med klubbens anmälningar för automatisk licensmatchning, eller Tempus PDF ”Anmälda simmare” för manuell kontroll. Du kan också börja med ett foto av en laguppställning.':'Inga tävlingar är publicerade ännu.'}</p> : <>
            <label>Tävling<select value={selected} onChange={e=>run(()=>load(e.target.value))}>
              {meets.map(m=><option key={m.id} value={m.id}>{m.title} · {m.start}</option>)}
            </select></label>
            <div className="meet-actions"><div><strong>{meetDate(meet)}</strong><small>{meet.source==='manual'?'Laguppställning':meet.source.toUpperCase()} · Uppdaterad {new Date(meet.updated_at).toLocaleString('sv-SE')}</small></div>
              <button className="primary-button" onClick={()=>run(async()=>{await load(selected);open('edit')})}>Ändra lagkapper · bild eller manuellt</button>
            </div>
            <div className="meet-actions">
              <input type="search" aria-label="Sök simmare" placeholder="Sök simmare" value={search} onChange={e=>setSearch(e.target.value)}/>
              <label className="meet-check"><input type="checkbox" checked={onlyRelay} onChange={e=>setOnlyRelay(e.target.checked)}/>Bara lagkapper</label>
              <button className="secondary-button" onClick={()=>run(()=>load(selected))}>Uppdatera</button>
            </div>
            <strong>{people.length} simmare i urvalet · {people.reduce((n,p)=>n+p.entries.length,0)} starter</strong>
            {people.map(p=><article className="meet-person" key={p.id}><div><strong>{p.name}</strong><small>{group(p)}</small></div>
              <div>{p.entries.map(s=>{
                const e=meet.events.find(e=>e.no===s.no)
                return <div key={s.no} className={s.team?'meet-relay':''}><b>#{s.no}</b> {e.label} {e.session && ' · Pass '+e.session}
                  {s.team && <strong> · {teamLabel(s.team)} · {legName(e,s.leg)}</strong>}
                  {s.time && <small>Anmälningstid {s.time} {s.pool}</small>}
                </div>
              })}</div></article>)}
            {lead && <button className="back-button" onClick={()=>{
              if(window.confirm('Ta bort '+meet.title+' och alla starter för hela klubben? Det går inte att ångra.'))save('delete',{id:selected,revision:meet.revision})
            }}>Ta bort tävlingen</button>}
          </>}
        </>}
        {mode==='import' && <Entries initial={draft} code={code} run={run} save={save}/>}
        {['edit','manual'].includes(mode) && <RelayEditor meet={mode==='edit'?meet:null} starts={mode==='edit'?starts:[]} {...{roster,save,code,aiEnabled,run}}/>}
      </fieldset>}
      {error && <p role="alert">{error} {!data && <button className="secondary-button" onClick={()=>run(()=>load())}>Försök igen</button>}</p>}
    </section>
  </>
}
