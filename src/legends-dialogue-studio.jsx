import React,{useContext,useState} from 'react'
import { defaultDialogue,dialogueError,linesFor,scenes,speechLimits } from '../shared/legends-dialogue.js'
import { initial } from '../shared/legends-player.js'
import { StudioContext } from './legends-studio-context.js'
import { StudioBar,useStudioEditor } from './legends-studio-editor.jsx'
import { sendLegends } from './swim-legends.jsx'
import { DialogueLines } from './legends-dialogue.jsx'
import './legends-dialogue-studio.css'

const identical=(a,b)=>a.coach===b.coach&&a.avatar===b.avatar
function changes(value,live){
  return Object.keys(scenes).flatMap(key=>linesFor(value,key).flatMap((pair,index)=>
    identical(pair,linesFor(live,key)[index])?[]:[{key,index,pair}]))
}

function Suggestions({scene,index,apply,replace,disabled}){
  const {code}=useContext(StudioContext)
  const [results,set]=useState([])
  const [busy,wait]=useState(false)
  const [error,warn]=useState('')
  async function generate(){
    if(busy||disabled)return
    wait(true);warn('');set([])
    try{
      const data=await sendLegends(code,{action:'studio-suggest-dialogue',kind:'dialogue',scene})
      if(data.scene!==scene||!data.proposals?.length)throw new Error('Inga förslag kom tillbaka.')
      set(data.proposals)
    }catch(error){warn(error.message||'Kunde inte skapa förslagen.')}
    finally{wait(false)}
  }
  return <section className="ld-generate">
    <h3>Förslag från AI</h3>
    <p>OpenAI får bara den förvalda spelhändelsen och skrivreglerna. Varje hämtning räknas mot klubbens AI-budget. Replikerna behöver granskas före publicering.</p>
    <button className="ld-ask" type="button" onClick={generate} disabled={disabled||busy}>
      {busy?'Skriver repliker…':results.length?'Hämta nya förslag':'✦ Skapa AI-förslag'}</button>
    {error&&<p role="alert">{error}</p>}
    <div aria-live="polite" aria-busy={busy}>
      {results.length>0&&<p>Välj ett förslag till variant {index+1} eller skriv egna repliker.</p>}
      {results.map((pair,i)=><div className="ld-option" key={i}>
      <div><p><strong>Tränare</strong> {pair.coach}</p><p><strong>Avatar</strong> {pair.avatar}</p></div>
      <button type="button" disabled={disabled} onClick={()=>{apply(pair);set([])}}>Använd förslag {i+1}</button>
    </div>)}
      {results.length===2&&<button type="button" disabled={disabled}
        onClick={()=>{replace(results);set([])}}>Använd båda som variant 1 och 2</button>}
    </div>
  </section>
}

export default function DialogueStudio(){
  const editor=useStudioEditor('dialogue',defaultDialogue)
  const {server,value,live,change,busy}=editor
  const [scene,select]=useState('plan')
  const [index,pick]=useState(0)
  const [review,approve]=useState(null)
  const pairs=linesFor(value,scene)
  const pair=pairs[index]
  const problem=dialogueError(value)
  const changed=changes(value,live)
  const reviewNeeded=!!changed.length&&!!server?.canPublish&&editor.different
  const reviewed=!reviewNeeded||review===value
  const disabled=busy||!server
  function replace(both,field){
    const lines={...value.lines}
    if(both.every((p,i)=>identical(p,scenes[scene].pairs[i])))delete lines[scene]
    else lines[scene]=both
    change({...value,lines},field)
  }
  function apply(next,field){
    replace(pairs.map((entry,i)=>i===index?next:entry),field)
  }
  return <section aria-label="Repliker i Balansstudion">
    <div className="ld-switch">
      <label><input type="checkbox" checked={value.enabled} disabled={disabled}
        onChange={event=>change({...value,enabled:event.target.checked})}/> Visa samtal och reaktionstexter i spelet</label>
      <p>Vanliga tips, animationer och träningsval finns kvar när samtalen är avstängda.</p>
    </div>
    <div className="ld-grid">
      <section>
        <label>Spelhändelse
          <select value={scene} onChange={event=>{select(event.target.value);pick(0)}}>
            {Object.entries(scenes).map(([id,{label}])=><option key={id} value={id}>{label}{changed.some(c=>c.key===id)?' · ändrad':''}</option>)}
          </select>
        </label>
        <div className="ld-picker" role="group" aria-label="Välj variant">
          {pairs.map((_,i)=><button type="button" aria-pressed={i===index} key={i} onClick={()=>pick(i)}>Variant {i+1}</button>)}
        </div>
        {Object.entries(speechLimits).map(([who,max])=><label key={who}>
          <span>{who==='coach'?'Min tränare':'Min avatar'} <small>{pair[who].length} / {max}</small></span>
          <textarea value={pair[who]} disabled={disabled} maxLength={max} rows={2}
            onChange={event=>apply({...pair,[who]:event.target.value},scene+index+who)}/>
        </label>)}
        <p>Håll tonen snäll och lekfull. Undvik namn, privata uppgifter och press. Skriv utan siffror. Spelet räknar ut tider och belöningar.</p>
        <button type="button" disabled={disabled||identical(pair,scenes[scene].pairs[index])}
          onClick={()=>apply(scenes[scene].pairs[index])}>Återställ den här varianten</button>
      </section>
      <section>
        <div className="ld-stage">
          <small>Förhandsvisning · {scenes[scene].label}</small>
          <DialogueLines pair={pair} model={initial} nickname="Nova"/>
        </div>
        {server?.canPublish?<Suggestions key={scene} {...{scene,index,apply,replace,disabled}}/>:
          server&&<p>Du kan skriva egna utkast. Huvudtränare och administratörer kan också skapa AI-förslag.</p>}
      </section>
    </div>
    {reviewNeeded&&<div className="ld-review">
      <h3>Granska ändrade repliker</h3>
      {changed.map(({key,index:i,pair:entry})=><div key={key+i} className="ld-option">
        <div><strong>{scenes[key].label} · Variant {i+1}</strong>
          <p>Tränare · {entry.coach}</p><p>Avatar · {entry.avatar}</p></div>
        <button type="button" onClick={()=>{select(key);pick(i)}}>Redigera</button>
      </div>)}
      <label><input type="checkbox" checked={reviewed} disabled={busy||!!problem}
        onChange={event=>approve(event.target.checked?value:null)}/> Jag har granskat replikerna och godkänner dem för klubbens simmare.</label>
    </div>}
    <StudioBar {...{editor,problem,reviewed}}/>
  </section>
}
