import React,{useState} from 'react'
import { favoriteFields,favorites,suggestedFavorite,likesText } from '../shared/legends-favorites.js'
import './legends-favorites.css'

export default function RoomFavorites({settings,gameId,save,updated,facts,disabled,suggestion,dismiss,revokeOnly}){
  const {config,revision,values}=settings
  const [choices,choose]=useState(()=>revokeOnly?{}:suggestion?{...values,[suggestion.key]:suggestion.value}:values)
  const [busy,wait]=useState(false)
  const [status,inform]=useState('')
  const [error,warn]=useState('')
  const changed=favoriteFields.some(k=>choices[k]!==values[k])
  function edit(key,value){
    const next={...choices}
    if(value)next[key]=value
    else delete next[key]
    choose(next)
    inform('')
    warn('')
  }
  async function commit(){
    if(busy||disabled||!changed)return
    wait(true)
    warn('')
    try{
      const saved=await save({action:'room-favorites',gameId,config,revision,values:choices})
      updated(saved)
      inform(Object.keys(choices).length?'Sparat! Jag kan berätta om mina favoriter när vi ses.':'Klart! Jag delar inga favoriter.')
    }catch(e){warn(e.message||'Kunde inte spara favoriterna. Öppna vyn igen.')}
    finally{wait(false)}
  }
  if(revokeOnly)return changed?<div className="sl-room-favorites">
    <p>Avatarsnack är pausat. Du kan ändå ta bort mina delade favoriter ur kompisarnas spelminnen.</p>
    <button type="button" disabled={busy||disabled} onClick={commit}>Sluta dela alla favoriter</button>
    {error&&<p role="alert">{error}</p>}
  </div>:status&&<p role="status">{status}</p>
  if(suggestion)return <div className="sl-room-favorites sl-quick-share">
    {status?<p role="status">{status}</p>:<>
      <strong>Får jag berätta att jag {likesText({[suggestion.key]:suggestion.value})}?</strong>
      <p>Avatarer jag pratar med i Klubbrummet kan minnas det och visa det under Min dag, även efter automatiska samtal.</p>
      {values[suggestion.key]&&<p>Det ersätter ”{values[suggestion.key]}” i Klubbrummet.</p>}
      <div>
        <button type="button" disabled={busy||disabled} onClick={dismiss}>Hoppa över</button>
        <button type="button" disabled={busy||disabled} className="sl-memory-save" onClick={commit}>
          {busy?'Sparar…':'Dela i Klubbrummet'}</button>
      </div>
      {error&&<p role="alert">{error}</p>}
    </>}
  </div>
  return <details className="sl-room-favorites">
    <summary>Favoriter i Klubbrummet · {Object.keys(values).length||'Av'}</summary>
    <p>Välj vad jag får berätta för andra avatarer när vi pratar, även automatiskt. De kan minnas det och visa det under Min dag.</p>
    {favoriteFields.map(key=>{
      const suggestion=suggestedFavorite(key,facts?.[key])
      return <div key={key}>
        <label>{{food:'Favoritmat',hobby:'På fritiden gillar jag att',color:'Favoritfärg',candy:'Favoritgodis'}[key]}
          <select disabled={busy||disabled} value={choices[key]||''} onChange={e=>edit(key,e.target.value)}>
            <option value="">Dela inte</option>
            {favorites[key].map(v=><option key={v} value={v}>{v}</option>)}
          </select>
        </label>
        {suggestion&&suggestion!==choices[key]&&<button type="button" disabled={busy||disabled}
          onClick={()=>edit(key,suggestion)}>Välj ”{suggestion}” från mitt minne</button>}
      </div>
    })}
    <small>Endast valen här delas. Byt favorit eller välj Dela inte och spara för att radera den gamla favoriten ur kompisarnas spelminnen.</small>
    <button type="button" className="sl-memory-save" disabled={busy||disabled||!changed} onClick={commit}>
      {busy?'Sparar…':'Spara delning'}</button>
    {status&&<p role="status">{status}</p>}
    {error&&<p role="alert">{error}</p>}
  </details>
}
